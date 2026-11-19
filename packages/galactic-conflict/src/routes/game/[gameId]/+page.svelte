<script lang="ts">
    import { onMount } from 'svelte';
    import { page } from '$app/stores';
    import GalacticConflictGame from '#lib/components/GalacticConflictGame.svelte';
    import WaitingRoom from '#lib/components/waitingRoom/WaitingRoom.svelte';
    import { goto } from '$app/navigation';
    import { clearGameStores } from '#lib/client/stores/gameStateStore.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { loadGameCreator } from '#lib/client/stores/clientStorage.js';
    import type { GalacticGameStateData, PendingGameData } from '#lib/game/entities/gameTypes.js';

    type GameApiResponse =
        | {
              status: 'PENDING';
              gameId: string;
              players: Array<{ slotIndex: number; name: string }>;
              pendingConfiguration?: any;
              createdAt?: number;
              rematchArrivedSlots?: number[];
          }
        | {
              status: 'ACTIVE' | 'COMPLETED';
              gameId: string;
              gameState: GalacticGameStateData;
              rematchGameId?: string;
          }
        | { error: string };

    let gameId = $derived($page.params.gameId);
    let gameState = $state<GalacticGameStateData | null>(null);
    let pendingGame = $state<PendingGameData | null>(null);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let rematchArriveSentForGameId = $state<string | null>(null);

    onMount(() => {
        void loadGame();
    });

    async function loadGame(options: { showLoading?: boolean } = {}) {
        if (!gameId) {
            error = 'Game ID is required';
            loading = false;
            return;
        }

        const showLoading = options.showLoading ?? (!gameState && !pendingGame);
        if (showLoading) {
            loading = true;
        }
        error = null;
        if (showLoading) {
            clearGameStores();
        }

        try {
            const response = await fetch(`/api/game/${gameId}`);

            if (!response.ok) {
                let errorMessage = response.statusText;
                try {
                    const errorData = (await response.json()) as { error?: string };
                    if (errorData && typeof errorData.error === 'string') {
                        errorMessage = errorData.error;
                    }
                } catch {
                    // If JSON parsing fails, use statusText
                }
                throw new Error(`Failed to load game: ${errorMessage}`);
            }

            const data = (await response.json()) as GameApiResponse;

            if ('error' in data) {
                throw new Error(data.error);
            }

            if (data.status === 'PENDING') {
                pendingGame = data as PendingGameData;
                gameState = null;
            } else {
                gameState = data.gameState;
                pendingGame = null;
            }
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to load game';
            console.error('Error loading game:', err);
        } finally {
            loading = false;
        }
    }

    function handleGameStarted() {
        void loadGame({ showLoading: false });
    }

    function handleGameLeft() {
        goto('/');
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
    <title>Galactic Conflict - Game {gameId}</title>
</svelte:head>

{#if loading}
    <div class="loading-container">
        <div class="loading-spinner"></div>
        <p>Loading galaxy...</p>
    </div>
{:else if error}
    <div class="error-container">
        <h2>Error</h2>
        <p>{error}</p>
        <button class="game-button game-button-primary" onclick={() => goto('/')}> Return Home </button>
    </div>
{:else if pendingGame && gameId}
    <WaitingRoom {gameId} initialGame={pendingGame} on:gameStarted={handleGameStarted} on:gameLeft={handleGameLeft} />
{:else if gameState && gameId}
    <GalacticConflictGame {gameId} initialState={gameState} />
{:else}
    <div class="error-container">
        <h2>Game Not Found</h2>
        <p>The requested game could not be found.</p>
        <button class="game-button game-button-primary" onclick={() => goto('/')}> Return Home </button>
    </div>
{/if}

<style>
    .loading-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        height: 100vh;
        color: #a78bfa;
    }

    .loading-spinner {
        width: 48px;
        height: 48px;
        border: 4px solid #4c1d95;
        border-top-color: #a78bfa;
        border-radius: 50%;
        animation: spin 1s linear infinite;
        margin-bottom: 1rem;
    }

    @keyframes spin {
        to {
            transform: rotate(360deg);
        }
    }

    .error-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        height: 100vh;
        color: #f87171;
        text-align: center;
        padding: 2rem;
    }

    .error-container h2 {
        margin-bottom: 1rem;
        font-size: 1.5rem;
    }

    .error-container p {
        margin-bottom: 2rem;
        color: #fca5a5;
    }
</style>
