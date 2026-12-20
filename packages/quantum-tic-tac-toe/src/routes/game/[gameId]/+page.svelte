<script lang="ts">
    import { tick } from 'svelte';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import {
        playPath,
        LoadingState,
        Button,
        GameInfoHeader,
        NameInput,
        PlayerSlotCard,
        WaitingRoomStatusMessage,
        useWaitingRoomSync,
        CollapsibleSidePanel,
        GameInstructionsModal,
        ConfirmationModal,
        REMATCH_WAITING_TEXT
    } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import QuantumBoard from '#lib/components/QuantumBoard.svelte';
    import GameInfoPanel from '#lib/components/GameInfoPanel.svelte';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import type { GameRecord, QuantumTTTState } from '#lib/game/types.js';
    import { chooseAiMove } from '#lib/game/ai/index.js';
    import { TUTORIAL_CARDS } from '#lib/tutorialContent.js';
    import { VERSION } from '#lib/version.js';

    const storage = createClientStorage({ prefix: 'qttt_' });

    let phase = $state<'loading' | 'waiting' | 'playing' | 'completed' | 'error'>('loading');
    let game = $state<GameRecord | null>(null);
    let quantumState = $state<QuantumTTTState | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let wsEverConnected = $state(false);
    let wsConnectGraceOver = $state(false);
    /** Covers the client's 10 s connect timeout plus its first retry before showing "Offline". */
    const WS_CONNECT_GRACE_MS = 20000;
    const wsConnecting = $derived(!wsConnected && !wsEverConnected && !wsConnectGraceOver);

    let aiBusy = $state(false);
    let aiVeryHardThinking = $state(false);
    let joining = $state(false);
    let joinError = $state<string | null>(null);
    let starting = $state(false);
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);
    let rematchArriveSentForGameId = $state<string | null>(null);
    let loadedGameId: string | null = null;
    let sidePanelOpen = $state(false);
    let showInstructionsModal = $state(false);
    let showResignConfirm = $state(false);
    const gameId = $derived(page.params.gameId as string);

    const isHost = $derived(
        mySlotIndex !== null && game != null && mySlotIndex === (game.hostSlotIndex ?? 0)
    );

    const activeSlot = $derived.by((): number | null => {
        if (!quantumState || quantumState.winner !== null || quantumState.phase === 'completed') {
            return null;
        }
        if (quantumState.phase === 'collapse_choice') {
            return quantumState.chooserSlot ?? null;
        }
        return quantumState.currentPlayer;
    });

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (phase === 'waiting') return 'waiting';
        if (phase === 'playing' || phase === 'completed') return 'playing';
        return 'none';
    }

    function handleWsGameUpdate(raw: QuantumTTTState & { status?: string; rematchGameId?: string }) {
        if (raw && typeof raw === 'object' && 'cells' in raw) {
            const { status: _wsStatus, rematchGameId, ...qs } = raw as QuantumTTTState & {
                status?: string;
                rematchGameId?: string;
            };
            const newState = qs as QuantumTTTState;
            quantumState = newState;
            if (rematchGameId && game) {
                game = { ...game, rematchGameId };
            }
            if (
                phase === 'playing' &&
                newState.winner !== null &&
                mySlotIndex !== null &&
                typeof window !== 'undefined'
            ) {
                phase = 'completed';
                if (game) game = { ...game, status: 'COMPLETED', quantumState: newState };
                if (newState.winner !== 'draw') {
                    const sound = mySlotIndex === newState.winner ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST;
                    audioSystem.playSound(sound).catch(() => {});
                }
            }
        }
    }

    useWaitingRoomSync<QuantumTTTState & { status?: string; rematchGameId?: string }>({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (mySlotIndex !== null ? String(mySlotIndex) : undefined),
        enabled: () => phase === 'waiting' || phase === 'playing' || phase === 'completed',
        pollMode: syncPollMode,
        fetchState: () => loadGame({ silent: true }),
        onGameUpdate: handleWsGameUpdate,
        onConnectionChange: connected => {
            wsConnected = connected;
            if (connected) wsEverConnected = true;
        }
    });

    $effect(() => {
        void gameId;
        wsEverConnected = false;
        wsConnectGraceOver = false;
        const id = setTimeout(() => (wsConnectGraceOver = true), WS_CONNECT_GRACE_MS);
        return () => clearTimeout(id);
    });

    const slotLabel = (slotIndex: number) => (slotIndex === 0 ? 'X' : 'O');

    function getSlotInfo(slotIndex: number) {
        if (!game) return { type: 'disabled' as const, name: '', canJoin: false, color: '#6b7280' };
        const p = game.players.find(x => x.slotIndex === slotIndex);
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
        if (
            res.gameState.winner !== null &&
            res.gameState.winner !== 'draw' &&
            mySlotIndex !== null &&
            typeof window !== 'undefined'
        ) {
            const sound = mySlotIndex === res.gameState.winner ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST;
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
            let creator = storage.loadGameCreator(gameId);
            const api = new GameApiClient(gameId);
            const data = await api.getGameState();

            // Validate stored creator info - if player is not in game, clear stale data
            if (creator && data.players) {
                const playerStillInGame = data.players.some(p => p.slotIndex === creator.playerSlotIndex);
                if (!playerStillInGame) {
                    storage.removeGameCreator(gameId);
                    creator = null;
                }
            }

            // Check for name conflicts before attempting to join
            const storedName = storage.loadPlayerName();
            if (storedName && data.status === 'PENDING' && !creator) {
                const reservedNames = new Set<string>();
                data.players?.forEach(p => {
                    if (p.name) reservedNames.add(p.name.toLowerCase().trim());
                });
                if (reservedNames.has(storedName.toLowerCase().trim())) {
                    joinError = `Name "${storedName}" is already taken. Please choose a different name.`;
                }
            }

            if (data.status === 'PENDING') {
                game = data;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'waiting';
                return;
            }
            if (data.status === 'ACTIVE') {
                game = data;
                quantumState = data.quantumState;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'playing';
                return;
            }
            if (data.status === 'COMPLETED') {
                game = data;
                quantumState = data.quantumState;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'completed';
                return;
            }
            if (!silent) {
                error = `Unexpected status: ${data.status}`;
                phase = 'error';
            }
        } catch (e) {
            if (!silent) {
                error = e instanceof Error ? e.message : 'Failed to load game';
                phase = 'error';
            }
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

    async function confirmResign() {
        showResignConfirm = false;
        if (game?.status !== 'ACTIVE' || mySlotIndex === null) return;
        error = null;
        try {
            const api = new GameApiClient(gameId);
            const res = await api.resign(mySlotIndex);
            if (game) {
                game = { ...game, endReason: 'RESIGNATION' };
            }
            afterMoveResult(res);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Resign failed';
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

        const pl = g.players.find(p => p.slotIndex === actor);
        if (!pl?.isAI || !pl.aiDifficulty) return;
        if (aiBusy) return;

        aiBusy = true;
        aiVeryHardThinking = pl.aiDifficulty === 'very_hard';
        const slot = actor;

        void (async () => {
            try {
                await new Promise(r => setTimeout(r, 320));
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

                const pl2 = g2.players.find(p => p.slotIndex === slot);
                if (!pl2?.isAI || !pl2.aiDifficulty) return;

                if (pl2.aiDifficulty === 'very_hard') {
                    await tick();
                    await new Promise<void>(resolve => {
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

    function resetClientPlayState() {
        rematchBusy = false;
        rematchError = null;
        rematchArriveSentForGameId = null;
        starting = false;
        aiBusy = false;
        aiVeryHardThinking = false;
        joining = false;
        joinError = null;
        error = null;
    }

    function persistSeatForRematch(rematchId: string) {
        const seat =
            mySlotIndex !== null ? game?.players.find(p => p.slotIndex === mySlotIndex) : undefined;
        const named =
            seat?.name.trim()
                ? seat
                : game?.players.find(
                      p =>
                          p.name.trim() &&
                          p.name.trim() === (storage.loadPlayerName() ?? '').trim()
                  );
        if (named?.name.trim()) {
            storage.saveGameCreator(rematchId, {
                playerId: String(named.slotIndex),
                playerSlotIndex: named.slotIndex,
                playerName: named.name
            });
            storage.savePlayerName(named.name);
        }
    }

    async function enterRematchGame(rematchId: string) {
        persistSeatForRematch(rematchId);
        rematchError = null;
        await goto(playPath(rematchId));
        loadedGameId = rematchId;
        resetClientPlayState();
        await loadGame();
    }

    async function handleRematch() {
        if (!game || mySlotIndex === null || rematchBusy) return;
        rematchBusy = true;
        rematchError = null;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.rematch(mySlotIndex);
            game = { ...game, rematchGameId: result.rematchGameId };
            await enterRematchGame(result.rematchGameId);
        } catch (e) {
            rematchError = e instanceof Error ? e.message : 'Failed to start rematch';
        } finally {
            rematchBusy = false;
        }
    }

    async function handleJoinRematch() {
        if (!game || mySlotIndex === null || rematchBusy) {
            if (!game?.rematchGameId) rematchError = 'Rematch is not ready yet';
            return;
        }
        if (!game.rematchGameId) {
            rematchError = 'Rematch is not ready yet';
            return;
        }
        rematchBusy = true;
        rematchError = null;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.rematch(mySlotIndex);
            game = { ...game, rematchGameId: result.rematchGameId };
            await enterRematchGame(result.rematchGameId);
        } catch (e) {
            rematchError = e instanceof Error ? e.message : 'Failed to join rematch';
        } finally {
            rematchBusy = false;
        }
    }

    async function announceRematchArrival(slot: number) {
        try {
            const api = new GameApiClient(gameId);
            const result = await api.arrive(slot);
            if (result.game) {
                game = result.game;
                if (result.game.status === 'ACTIVE' || result.started) {
                    quantumState = result.game.quantumState;
                    phase = 'playing';
                }
            }
        } catch {
            rematchArriveSentForGameId = null;
            await loadGame({ silent: true });
        }
    }

    async function handleHostStart() {
        if (!game || mySlotIndex === null) return;
        starting = true;
        try {
            const api = new GameApiClient(gameId);
            const result = await api.start(mySlotIndex);
            game = result.game;
            quantumState = result.game.quantumState;
            phase = 'playing';
        } catch (e) {
            error = e instanceof Error ? e.message : 'Failed to start';
        } finally {
            starting = false;
        }
    }

    $effect(() => {
        const g = game;
        const slot = mySlotIndex;
        if (!g || phase !== 'waiting' || slot === null) return;
        if (g.status !== 'PENDING') return;
        if (g.rematchArrivedSlots === undefined) return;
        if (rematchArriveSentForGameId === g.gameId) return;
        rematchArriveSentForGameId = g.gameId;
        void announceRematchArrival(slot);
    });

    $effect(() => {
        const id = gameId;
        if (!id || id === loadedGameId) return;
        loadedGameId = id;
        resetClientPlayState();
        void loadGame();
    });
</script>

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Quantum tic-tac-toe"
        subtitle="Linked pairs and loop resolutions"
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    />
{/if}

{#if showResignConfirm}
    <ConfirmationModal
        isOpen={showResignConfirm}
        title="Resign?"
        message="Are you sure you want to resign? Your opponent will win the game."
        confirmText="Resign"
        onconfirm={confirmResign}
        oncancel={() => (showResignConfirm = false)}
    />
{/if}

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
            {gameId}
            playerCount={game.players.filter(p => p.name).length}
            maxPlayers={2}
            isConnected={wsConnected}
            {wsConnecting}
        />
        <WaitingRoomStatusMessage
            openSlotsCount={2 - game.players.filter(p => p.name).length}
            {gameId}
            waitingText={game.rematchArrivedSlots !== undefined
                ? REMATCH_WAITING_TEXT
                : 'Waiting for the other player to join...'}
        />
        {#if mySlotIndex === null && game.players.some(p => !p.name)}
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
                <PlayerSlotCard {slotIndex} slotInfo={getSlotInfo(slotIndex)} {slotLabel} />
            {/each}
        </div>
        {#if isHost && game.rematchArrivedSlots !== undefined}
            <div class="host-actions">
                <Button variant="primary" onclick={handleHostStart} disabled={starting}>
                    {starting ? 'Starting…' : 'Start game'}
                </Button>
            </div>
        {/if}
        <Button variant="secondary" onclick={() => goto('/')}>Leave</Button>
    </div>
{:else if (phase === 'playing' || phase === 'completed') && game && quantumState}
    {@const g = game}
    {@const qs = quantumState}
    {@const isGameOver = phase === 'completed'}
    <div class="game-interface" data-testid="game-interface">
        {#if error}
            <p class="error-banner">{error}</p>
        {/if}
        <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="qtt-game-main">
            {#snippet panel()}
                <GameInfoPanel
                    game={g}
                    {mySlotIndex}
                    isConnected={wsConnected}
                    {wsConnecting}
                    {isGameOver}
                    {activeSlot}
                    {rematchBusy}
                    {rematchError}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructionsModal = true;
                    }}
                    onResign={() => {
                        sidePanelOpen = false;
                        showResignConfirm = true;
                    }}
                    onLeave={() => goto('/')}
                    onRematch={handleRematch}
                    onJoinRematch={g.rematchGameId ? handleJoinRematch : undefined}
                />
            {/snippet}
            {#snippet main()}
                <div class="play-area">
                    <QuantumBoard
                        quantumState={qs}
                        mySlotIndex={mySlotIndex ?? -1}
                        players={g.players}
                        disabled={isGameOver}
                        {aiVeryHardThinking}
                        onSpooky={handleSpooky}
                        onCollapse={handleCollapse}
                    />
                </div>
            {/snippet}
        </CollapsibleSidePanel>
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
    .game-interface {
        width: 100%;
        max-width: 100%;
        height: 100dvh;
        overflow: hidden;
        background: var(--bg-page, #0f172a);
        position: relative;
    }
    .game-interface :global(.collapsible-root),
    .game-interface :global(.collapsible-layout),
    .game-interface :global(.qtt-game-main) {
        width: 100%;
        max-width: 100%;
        min-width: 0;
        overflow-x: hidden;
    }
    .play-area {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-start;
        width: 100%;
        min-height: 100%;
        padding: 1rem;
        box-sizing: border-box;
        overflow: auto;
    }
    .error {
        color: #f87171;
        margin: 0;
    }
    .error-banner {
        position: absolute;
        top: 0.5rem;
        left: 50%;
        transform: translateX(-50%);
        z-index: 20;
        color: #fca5a5;
        margin: 0;
        font-size: 0.95rem;
        background: rgba(15, 23, 42, 0.9);
        padding: 0.35rem 0.75rem;
        border-radius: 4px;
    }
    .slots {
        display: flex;
        gap: 1rem;
        flex-wrap: wrap;
        justify-content: center;
    }
    .host-actions {
        display: flex;
        justify-content: center;
    }
</style>
