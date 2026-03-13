<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import { LoadingState, Button, GameInfoHeader, PlayerSlotCard, WaitingRoomStatusMessage } from 'shared-ui';
    import { WebSocketClient } from 'multiplayer-framework/client';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import TTTBoard from '$lib/components/TTTBoard.svelte';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import type { GameRecord, TTTState } from '$lib/game/types';

    const storage = createClientStorage({ prefix: 'ttt_' });
    const WAITING_POLL_INTERVAL_MS = 1500;
    const PLAYING_POLL_INTERVAL_MS = 2500;

    let phase = $state<'loading' | 'waiting' | 'playing' | 'completed' | 'error'>('loading');
    let game = $state<GameRecord | null>(null);
    let tttState = $state<TTTState | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);

    let wsClient: WebSocketClient<TTTState & { status?: string }> | null = null;
    let waitingPollId: ReturnType<typeof setInterval> | null = null;
    let playingPollId: ReturnType<typeof setInterval> | null = null;
    const gameId = $derived($page.params.gameId as string);

    function getSlotInfo(slotIndex: number) {
        if (!game) return { type: 'disabled' as const, name: '', canJoin: false, color: '#6b7280' };
        const p = game.players.find((x) => x.slotIndex === slotIndex);
        if (!p?.name)
            return {
                type: 'open' as const,
                name: 'Empty',
                canJoin: false,
                color: '#10b981',
                isCurrentPlayer: false
            };
        return {
            type: slotIndex === 0 ? ('creator' as const) : ('taken' as const),
            name: p.name,
            canJoin: false,
            color: p.color,
            isCurrentPlayer: mySlotIndex === slotIndex
        };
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
                tttState = data.tttState;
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
                tttState = data.tttState;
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
        wsClient = new WebSocketClient<TTTState & { status?: string }>(WEBSOCKET_CONFIG);
        wsClient.onConnectionChange((connected) => (wsConnected = connected));
        wsClient.onGameUpdate((state) => {
            if (state && typeof state === 'object' && 'board' in state) {
                const newState = state as TTTState;
                tttState = newState;
                if (
                    phase === 'playing' &&
                    newState.winner !== null &&
                    newState.winner !== 'draw' &&
                    mySlotIndex !== null &&
                    typeof window !== 'undefined'
                ) {
                    phase = 'completed';
                    if (game) game = { ...game, status: 'COMPLETED', tttState: newState };
                    stopPlayingPoll();
                    const sound =
                        mySlotIndex === newState.winner ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST;
                    audioSystem.playSound(sound).catch(() => {});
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

    async function handlePlace(cell: number) {
        if (game?.status !== 'ACTIVE' || mySlotIndex === null || !tttState) return;
        try {
            const api = new GameApiClient(gameId);
            const res = await api.place(cell, mySlotIndex);
            tttState = res.gameState;
            if (res.status === 'COMPLETED') {
                game = { ...game, status: 'COMPLETED', tttState: res.gameState };
                phase = 'completed';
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
        } catch (e) {
            error = e instanceof Error ? e.message : 'Invalid move';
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
        <Button variant="secondary" onclick={() => goto('/')}>Back to lobby</Button>
    </div>
{:else if phase === 'waiting' && game}
    <div class="game-page">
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
        <div class="slots">
            {#each [0, 1] as slotIndex}
                <PlayerSlotCard slotIndex={slotIndex} slotInfo={getSlotInfo(slotIndex)} />
            {/each}
        </div>
        <Button variant="secondary" onclick={() => goto('/')}>Leave</Button>
    </div>
{:else if (phase === 'playing' || phase === 'completed') && game && tttState}
    <div class="game-page">
        <TTTBoard
            state={tttState}
            mySlotIndex={mySlotIndex ?? -1}
            players={game.players}
            disabled={phase === 'completed'}
            onPlace={handlePlace}
        />
        <Button variant="secondary" onclick={() => goto('/')}>Back to lobby</Button>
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
    .slots {
        display: flex;
        gap: 1rem;
        flex-wrap: wrap;
        justify-content: center;
    }
</style>
