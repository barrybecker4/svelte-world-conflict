<script lang="ts">
    import { onMount } from 'svelte';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import {
        playPath,
        LoadingState,
        Button,
        RematchActions,
        useWaitingRoomSync,
        LOBBY_HOME_PATH
    } from 'shared-ui';
    import TttWaitingRoom from '#lib/components/TttWaitingRoom.svelte';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '#lib/GameApiClient.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import TTTBoard from '#lib/components/TTTBoard.svelte';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import type { GameRecord, TTTState } from '#lib/game/types.js';

    const storage = createClientStorage({ prefix: 'ttt_' });

    let phase = $state<'loading' | 'waiting' | 'playing' | 'completed' | 'error'>('loading');
    let game = $state<GameRecord | null>(null);
    let tttState = $state<TTTState | null>(null);
    let mySlotIndex = $state<number | null>(null);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);
    let rematchArriveSentForGameId = $state<string | null>(null);
    let loadedGameId: string | null = null;

    const gameId = $derived(page.params.gameId as string);

    function syncPollMode(): 'waiting' | 'playing' | 'none' {
        if (phase === 'waiting') return 'waiting';
        if (phase === 'playing' || phase === 'completed') return 'playing';
        return 'none';
    }

    function handleWsGameUpdate(raw: TTTState & { status?: string; rematchGameId?: string }) {
        if (raw && typeof raw === 'object' && 'board' in raw) {
            const { status: _wsStatus, rematchGameId, ...rest } = raw;
            const newState = rest as TTTState;
            tttState = newState;
            if (rematchGameId && game) {
                game = { ...game, rematchGameId };
            }
            if (phase === 'playing' && newState.winner !== null && mySlotIndex !== null) {
                phase = 'completed';
                if (game) game = { ...game, status: 'COMPLETED', tttState: newState };
                if (newState.winner !== 'draw') {
                    const sound = mySlotIndex === newState.winner ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST;
                    audioSystem.playSound(sound).catch(() => {});
                }
            }
        }
    }

    useWaitingRoomSync<TTTState & { status?: string; rematchGameId?: string }>({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => (mySlotIndex !== null ? String(mySlotIndex) : undefined),
        enabled: () => phase === 'playing' || phase === 'completed',
        pollMode: syncPollMode,
        fetchState: () => loadGame({ silent: true }),
        onGameUpdate: handleWsGameUpdate,
        onGameStarted: () => {
            void loadGame({ silent: true });
        },
        onConnectionChange: connected => {
            wsConnected = connected;
        }
    });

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
                mySlotIndex =
                    creator &&
                    data.players.some(
                        player => player.slotIndex === creator.playerSlotIndex && player.name === creator.playerName
                    )
                        ? creator.playerSlotIndex
                        : null;
                phase = 'waiting';
                return;
            }
            if (data.status === 'ACTIVE') {
                game = data;
                tttState = data.tttState;
                mySlotIndex = creator?.playerSlotIndex ?? null;
                phase = 'playing';
                return;
            }
            if (data.status === 'COMPLETED') {
                game = data;
                tttState = data.tttState;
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

    async function handlePlace(cell: number) {
        if (game?.status !== 'ACTIVE' || mySlotIndex === null || !tttState) return;
        try {
            const api = new GameApiClient(gameId);
            const res = await api.place(cell, mySlotIndex);
            tttState = res.gameState;
            if (res.status === 'COMPLETED') {
                game = { ...game, status: 'COMPLETED', tttState: res.gameState };
                phase = 'completed';
                if (res.gameState.winner !== null && res.gameState.winner !== 'draw' && mySlotIndex !== null) {
                    const sound = mySlotIndex === res.gameState.winner ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST;
                    audioSystem.playSound(sound).catch(() => {});
                }
            }
        } catch (e) {
            error = e instanceof Error ? e.message : 'Invalid move';
        }
    }

    function persistSeatForRematch(rematchId: string) {
        const seat =
            mySlotIndex !== null ? game?.players.find(p => p.slotIndex === mySlotIndex) : undefined;
        if (seat?.name.trim()) {
            storage.saveGameCreator(rematchId, {
                playerId: String(seat.slotIndex),
                playerSlotIndex: seat.slotIndex,
                playerName: seat.name
            });
            storage.savePlayerName(seat.name);
        }
    }

    async function enterRematchGame(rematchId: string) {
        persistSeatForRematch(rematchId);
        rematchError = null;
        await goto(playPath(rematchId));
        loadedGameId = rematchId;
        rematchArriveSentForGameId = null;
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
                    tttState = result.game.tttState;
                    phase = 'playing';
                }
            }
        } catch {
            rematchArriveSentForGameId = null;
            await loadGame({ silent: true });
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
        rematchArriveSentForGameId = null;
        void loadGame();
    });

    onMount(() => {
        loadedGameId = gameId;
        void loadGame();
    });
</script>

{#if phase === 'loading'}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading game..." />
    </div>
{:else if phase === 'error'}
    <div class="game-page">
        <p class="error">{error}</p>
        <Button variant="secondary" onclick={() => goto(LOBBY_HOME_PATH)}>Back to lobby</Button>
    </div>
{:else if phase === 'waiting' && game}
    <TttWaitingRoom
        {gameId}
        initialGame={game}
        onGameStarted={() => void loadGame({ silent: true })}
        onGameLeft={() => void goto(LOBBY_HOME_PATH)}
    />
{:else if (phase === 'playing' || phase === 'completed') && game && tttState}
    <div class="game-page" data-testid="game-interface">
        <TTTBoard
            state={tttState}
            mySlotIndex={mySlotIndex ?? -1}
            players={game.players}
            disabled={phase === 'completed'}
            onPlace={handlePlace}
        />
        {#if phase === 'completed' && mySlotIndex !== null}
            <RematchActions
                hasRematch={!!game.rematchGameId}
                {rematchBusy}
                {rematchError}
                onRematch={handleRematch}
                onJoinRematch={game.rematchGameId ? handleJoinRematch : undefined}
            />
        {/if}
        <Button variant="secondary" onclick={() => goto(LOBBY_HOME_PATH)}>Back to lobby</Button>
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
</style>
