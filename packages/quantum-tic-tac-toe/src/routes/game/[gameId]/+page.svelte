<script lang="ts">
    import { onMount, onDestroy, tick } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import { LoadingState, Button, GameInfoHeader, NameInput, PlayerSlotCard, WaitingRoomStatusMessage } from 'shared-ui';
    import { WebSocketClient } from 'multiplayer-framework/client';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import QuantumBoard from '$lib/components/QuantumBoard.svelte';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import type { GameRecord, QuantumTTTState } from '$lib/game/types';
    import { chooseAiMove } from '$lib/game/ai';

    const storage = createClientStorage({ prefix: 'qttt_' });
    const WAITING_POLL_INTERVAL_MS = 1500;
    const PLAYING_POLL_INTERVAL_MS = 2500;

    let phase = $state<'loading' | 'waiting' | 'playing' | 'completed' | 'error'>('loading');
    let game = $state<GameRecord | null>(null);
    let quantumState = $state<QuantumTTTState | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);

    let wsClient: WebSocketClient<QuantumTTTState & { status?: string }> | null = null;
    let waitingPollId: ReturnType<typeof setInterval> | null = null;
    let playingPollId: ReturnType<typeof setInterval> | null = null;
    let aiBusy = $state(false);
    let aiVeryHardThinking = $state(false);
    let joining = $state(false);
    let joinError = $state<string | null>(null);
    const gameId = $derived($page.params.gameId as string);

    const slotLabel = (slotIndex: number) => (slotIndex === 0 ? 'X' : 'O');

    function getSlotInfo(slotIndex: number) {
        if (!game) return { type: 'disabled' as const, name: '', canJoin: false, color: '#6b7280' };
        const p = game.players.find((x) => x.slotIndex === slotIndex);
        const host = game.hostSlotIndex ?? 0;
        if (!p?.name)
            return {
                type: 'open' as const,
                name: 'Empty',
                canJoin: false,
                color: '#10b981',
                isCurrentPlayer: false
            };
        if (p.isAI) {
            return {
                type: 'ai' as const,
                name: p.name,
                canJoin: false,
                color: p.color,
                isCurrentPlayer: mySlotIndex === slotIndex
            };
        }
        if (slotIndex === host) {
            return {
                type: 'creator' as const,
                name: p.name,
                canJoin: false,
                color: p.color,
                isCurrentPlayer: mySlotIndex === slotIndex
            };
        }
        return {
            type: 'taken' as const,
            name: p.name,
            canJoin: false,
            color: p.color,
            isCurrentPlayer: mySlotIndex === slotIndex
        };
    }

    function afterMoveResult(res: { gameState: QuantumTTTState; status: string }) {
        quantumState = res.gameState;
        if (res.status !== 'COMPLETED' || !game) return;
        game = { ...game, status: 'COMPLETED', quantumState: res.gameState };
        phase = 'completed';
        stopPlayingPoll();
        if (
            res.gameState.winner !== null &&
            res.gameState.winner !== 'draw' &&
            mySlotIndex !== null &&
            typeof window !== 'undefined'
        ) {
            const sound =
                mySlotIndex === res.gameState.winner ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST;
            audioSystem.playSound(sound).catch(() => {});
        }
    }

    async function loadGame(opts?: { silent?: boolean }) {
        const silent = opts?.silent === true;
        if (!silent) {
            phase = 'loading';
            error = null;
        }
        try {
            const creator = storage.loadGameCreator(gameId);
            const api = new GameApiClient(gameId);
            const data = await api.getGameState();

            if (data.status === 'PENDING') {
                game = data;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'waiting';
                connectWebSocket();
                startWaitingPoll();
                return;
            }
            if (data.status === 'ACTIVE') {
                stopWaitingPoll();
                game = data;
                quantumState = data.quantumState;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'playing';
                connectWebSocket();
                startPlayingPoll();
                return;
            }
            if (data.status === 'COMPLETED') {
                stopWaitingPoll();
                stopPlayingPoll();
                game = data;
                quantumState = data.quantumState;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'completed';
                return;
            }
            if (!silent) {
                stopWaitingPoll();
                stopPlayingPoll();
                error = `Unexpected status: ${data.status}`;
                phase = 'error';
            }
        } catch (e) {
            if (!silent) {
                stopWaitingPoll();
                stopPlayingPoll();
                error = e instanceof Error ? e.message : 'Failed to load game';
                phase = 'error';
            }
        }
    }

    function connectWebSocket() {
        if (typeof window === 'undefined' || wsClient) return;
        wsClient = new WebSocketClient<QuantumTTTState & { status?: string }>(WEBSOCKET_CONFIG);
        wsClient.onConnectionChange((connected) => (wsConnected = connected));
        wsClient.onGameUpdate((raw) => {
            if (raw && typeof raw === 'object' && 'cells' in raw) {
                const { status: _wsStatus, ...qs } = raw as QuantumTTTState & { status?: string };
                const newState = qs as QuantumTTTState;
                quantumState = newState;
                if (
                    phase === 'playing' &&
                    newState.winner !== null &&
                    mySlotIndex !== null &&
                    typeof window !== 'undefined'
                ) {
                    phase = 'completed';
                    if (game) game = { ...game, status: 'COMPLETED', quantumState: newState };
                    stopPlayingPoll();
                    if (newState.winner !== 'draw') {
                        const sound =
                            mySlotIndex === newState.winner ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST;
                        audioSystem.playSound(sound).catch(() => {});
                    }
                }
            }
        });
        wsClient.onGameStarted(() => {
            loadGame();
        });
        wsClient.connect(gameId).catch(() => {});
    }

    function startWaitingPoll() {
        stopWaitingPoll();
        if (typeof window === 'undefined') return;
        waitingPollId = setInterval(() => loadGame({ silent: true }), WAITING_POLL_INTERVAL_MS);
    }

    function stopWaitingPoll() {
        if (waitingPollId !== null) {
            clearInterval(waitingPollId);
            waitingPollId = null;
        }
    }

    function startPlayingPoll() {
        stopPlayingPoll();
        if (typeof window === 'undefined') return;
        playingPollId = setInterval(() => loadGame({ silent: true }), PLAYING_POLL_INTERVAL_MS);
    }

    function stopPlayingPoll() {
        if (playingPollId !== null) {
            clearInterval(playingPollId);
            playingPollId = null;
        }
    }

    async function handleSpooky(a: number, b: number) {
        if (game?.status !== 'ACTIVE' || mySlotIndex === null || !quantumState) return;
        error = null;
        try {
            const api = new GameApiClient(gameId);
            const res = await api.spookyMove(a, b, mySlotIndex);
            afterMoveResult(res);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Invalid move';
        }
    }

    async function handleCollapse(optionIndex: 0 | 1) {
        if (game?.status !== 'ACTIVE' || mySlotIndex === null || !quantumState) return;
        error = null;
        try {
            const api = new GameApiClient(gameId);
            const res = await api.collapseChoice(optionIndex, mySlotIndex);
            afterMoveResult(res);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Could not resolve loop';
        }
    }

    $effect(() => {
        const g = game;
        const qs = quantumState;
        const ph = phase;
        if (!g || !qs || g.status !== 'ACTIVE' || ph !== 'playing') return;

        const actor: 0 | 1 | null =
            qs.phase === 'playing'
                ? (qs.currentPlayer as 0 | 1)
                : qs.phase === 'collapse_choice' && qs.chooserSlot !== undefined
                  ? qs.chooserSlot
                  : null;
        if (actor !== 0 && actor !== 1) return;

        const pl = g.players.find((p) => p.slotIndex === actor);
        if (!pl?.isAI || !pl.aiDifficulty) return;
        if (aiBusy) return;

        aiBusy = true;
        aiVeryHardThinking = pl.aiDifficulty === 'very_hard';
        const slot = actor;

        void (async () => {
            try {
                await new Promise((r) => setTimeout(r, 320));
                const q2 = quantumState;
                const g2 = game;
                if (!q2 || !g2 || g2.status !== 'ACTIVE' || phase !== 'playing') return;

                const actor2: 0 | 1 | null =
                    q2.phase === 'playing'
                        ? (q2.currentPlayer as 0 | 1)
                        : q2.phase === 'collapse_choice' && q2.chooserSlot !== undefined
                          ? q2.chooserSlot
                          : null;
                if (actor2 !== slot) return;

                const pl2 = g2.players.find((p) => p.slotIndex === slot);
                if (!pl2?.isAI || !pl2.aiDifficulty) return;

                if (pl2.aiDifficulty === 'very_hard') {
                    await tick();
                    await new Promise<void>((resolve) => {
                        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
                    });
                }

                const move = chooseAiMove(q2, slot, pl2.aiDifficulty);
                const api = new GameApiClient(gameId);
                if (move.type === 'spooky') {
                    const res = await api.spookyMove(move.a, move.b, slot);
                    afterMoveResult(res);
                } else {
                    const res = await api.collapseChoice(move.optionIndex, slot);
                    afterMoveResult(res);
                }
            } catch (e) {
                error = e instanceof Error ? e.message : 'AI move failed';
            } finally {
                aiBusy = false;
                aiVeryHardThinking = false;
            }
        })();
    });

    /** Lets a deep-linked visitor (no localStorage for this game) join directly from the waiting room. */
    async function handleJoinFromDeepLink(name: string) {
        if (joining) return;
        joining = true;
        joinError = null;
        try {
            const result = await GameApiClient.joinGame(gameId, name);
            storage.savePlayerName(name);
            storage.saveGameCreator(gameId, {
                playerId: String(result.player.slotIndex),
                playerSlotIndex: result.player.slotIndex,
                playerName: result.player.name
            });
            await loadGame({ silent: true });
        } catch (e) {
            joinError = e instanceof Error ? e.message : 'Failed to join game';
        } finally {
            joining = false;
        }
    }

    onMount(() => {
        loadGame();
    });

    onDestroy(() => {
        stopWaitingPoll();
        stopPlayingPoll();
        wsClient?.disconnect();
        wsClient = null;
    });
</script>

{#if phase === 'loading'}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading game..." />
    </div>
{:else if phase === 'error'}
    <div class="game-page">
        <p class="error">{error}</p>
        <Button variant="secondary" onclick={() => goto('/')}>Back to home</Button>
    </div>
{:else if phase === 'waiting' && game}
    <div class="game-page" data-testid="waiting-room">
        <GameInfoHeader
            gameId={gameId}
            playerCount={game.players.filter((p) => p.name).length}
            maxPlayers={2}
            isConnected={wsConnected}
        />
        <WaitingRoomStatusMessage
            openSlotsCount={2 - game.players.filter((p) => p.name).length}
            gameId={gameId}
            waitingText="Waiting for the other player to join..."
        />
        {#if mySlotIndex === null && game.players.some((p) => !p.name)}
            <NameInput
                title="Join this game"
                buttonText="Join game"
                initialName={storage.loadPlayerName() ?? ''}
                loading={joining}
                error={joinError}
                onsubmit={({ name }) => handleJoinFromDeepLink(name)}
            />
        {/if}
        <div class="slots">
            {#each [0, 1] as slotIndex}
                <PlayerSlotCard
                    slotIndex={slotIndex}
                    slotInfo={getSlotInfo(slotIndex)}
                    {slotLabel}
                />
            {/each}
        </div>
        <Button variant="secondary" onclick={() => goto('/')}>Leave</Button>
    </div>
{:else if (phase === 'playing' || phase === 'completed') && game && quantumState}
    <div class="game-page" data-testid="game-interface">
        {#if error}
            <p class="error-banner">{error}</p>
        {/if}
        <QuantumBoard
            quantumState={quantumState}
            mySlotIndex={mySlotIndex ?? -1}
            players={game.players}
            disabled={phase === 'completed'}
            aiVeryHardThinking={aiVeryHardThinking}
            onSpooky={handleSpooky}
            onCollapse={handleCollapse}
        >
            {#snippet footer()}
                <Button variant="secondary" onclick={() => goto('/')}>
                    {phase === 'completed' ? 'Play again' : 'Back to home'}
                </Button>
            {/snippet}
        </QuantumBoard>
    </div>
{:else}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading..." />
    </div>
{/if}

<style>
    .game-page {
        min-height: 100vh;
        padding: 1rem;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1.5rem;
    }
    .error {
        color: #f87171;
        margin: 0;
    }
    .error-banner {
        color: #fca5a5;
        margin: 0;
        font-size: 0.95rem;
    }
    .slots {
        display: flex;
        gap: 1rem;
        flex-wrap: wrap;
        justify-content: center;
    }
</style>
