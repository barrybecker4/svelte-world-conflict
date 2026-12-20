<script lang="ts">
    import { onMount } from 'svelte';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import { Button, LoadingState } from 'shared-ui';
    import SpaceWarGame from '#lib/components/SpaceWarGame.svelte';
    import WaitingRoom from '#lib/components/waitingRoom/WaitingRoom.svelte';
    import type { SpaceWarState, PendingGameData } from '#lib/game/entities/gameTypes.js';
    import type { SpaceWarPlayMode } from '#lib/game/playMode.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { loadGameCreator } from '#lib/client/stores/clientStorage.js';

    type GameApiResponse =
        | PendingGameData
        | {
              status: 'ACTIVE' | 'COMPLETED';
              gameId: string;
              gameState: SpaceWarState;
              playMode?: SpaceWarPlayMode;
              rematchGameId?: string;
          }
        | { error: string };

    let gameId = $derived(page.params.gameId);
    let gameState = $state<SpaceWarState | null>(null);
    let playMode = $state<SpaceWarPlayMode>('room');
    let rematchGameId = $state<string | undefined>(undefined);
    let pendingGame = $state<PendingGameData | null>(null);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let rematchArriveSentForGameId = $state<string | null>(null);
    let gameStartSignalReceived = $state(false);

    onMount(() => {
        loadGame();
    });

    async function loadGame(options: { showLoading?: boolean; retryOnPending?: boolean } = {}) {
        if (!gameId) {
            error = 'Game ID required';
            loading = false;
            return;
        }

        const showLoading = options.showLoading ?? (!gameState && !pendingGame);
        if (showLoading) {
            loading = true;
        }
        error = null;

        try {
            const response = await fetch(`/api/game/${gameId}`, {
                cache: 'no-store'
            });
            if (!response.ok) {
                throw new Error('Failed to load game');
            }

            const data = (await response.json()) as GameApiResponse;
            if ('error' in data) {
                throw new Error(data.error);
            }

            if (data.status === 'PENDING') {
                // If we received a start signal but KV still says PENDING, retry after a delay
                if (gameStartSignalReceived && options.retryOnPending !== false) {
                    await new Promise(resolve => setTimeout(resolve, 500));
                    return loadGame({ showLoading: false, retryOnPending: false });
                }
                pendingGame = data;
                gameState = null;
                playMode = 'room';
            } else {
                gameState = data.gameState;
                playMode = data.playMode ?? 'room';
                rematchGameId = data.rematchGameId;
                pendingGame = null;
                gameStartSignalReceived = false;
            }
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to load game';
        } finally {
            loading = false;
        }
    }

    function handleGameStarted() {
        gameStartSignalReceived = true;
        void loadGame({ showLoading: false });
    }

    $effect(() => {
        const g = pendingGame;
        const id = gameId;
        if (!g || !id || g.status !== 'PENDING') return;
        if (g.rematchArrivedSlots === undefined) return;
        if (rematchArriveSentForGameId === id) return;
        const creator = loadGameCreator(id);
        if (creator == null || typeof creator.playerSlotIndex !== 'number') return;
        rematchArriveSentForGameId = id;
        void GameApiClient.arrive(id, creator.playerSlotIndex)
            .then(result => {
                if (result.started) {
                    void loadGame({ showLoading: false });
                }
            })
            .catch(() => {
                rematchArriveSentForGameId = null;
            });
    });
</script>

<svelte:head>
    <title>Space War</title>
</svelte:head>

{#if loading}
    <div class="state-container">
        <LoadingState loading={true} loadingText="Loading arena..." />
    </div>
{:else if error}
    <div class="state-container">
        <p class="error-text">{error}</p>
        <Button variant="primary" onclick={() => goto('/')}>Home</Button>
    </div>
{:else if pendingGame && gameId}
    <WaitingRoom
        {gameId}
        initialGame={pendingGame}
        onGameStarted={handleGameStarted}
        onGameLeft={() => goto('/?view=lobby')}
    />
{:else if gameState && gameId}
    <SpaceWarGame {gameId} initialState={gameState} {playMode} initialRematchGameId={rematchGameId} />
{:else}
    <div class="state-container">
        <p class="error-text">Game not found</p>
        <Button variant="primary" onclick={() => goto('/')}>Home</Button>
    </div>
{/if}

<style>
    .state-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-height: 100vh;
        gap: 1rem;
        padding: 1.5rem;
    }

    .error-text {
        color: var(--text-tertiary);
        margin: 0;
    }
</style>
