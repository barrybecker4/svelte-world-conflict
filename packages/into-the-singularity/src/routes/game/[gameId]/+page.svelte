<script lang="ts">
    import { page } from '$app/stores';
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { gameState, initializeGameState } from '$lib/stores/gameState';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import type { GameStateData } from '$lib/game/types';
    import GameView from '$lib/components/GameView.svelte';
    import WaitingRoom from '$lib/components/waitingRoom/WaitingRoom.svelte';

    let loading = $state(true);
    let error: string | null = $state(null);
    let gameData: any = $state(null);

    const gameId = $derived($page.params.gameId);

    onMount(async () => {
        // Validate gameId format
        if (!gameId || !gameId.startsWith('its-')) {
            error = `Invalid game ID: ${gameId}. Game IDs for Into the Singularity should start with 'its-'`;
            loading = false;
            return;
        }
        await loadGame();
    });

    async function loadGame() {
        try {
            console.log(`[Into the Singularity] Loading game ${gameId}`);
            const response = await fetch(`/api/game/${gameId}`);
            if (!response.ok) {
                const errorData = await response.json().catch(() => ({})) as { error?: string };
                console.error(`[Into the Singularity] Failed to load game ${gameId}:`, errorData);
                throw new Error(errorData.error || 'Failed to load game');
            }
            gameData = await response.json();
            console.log(`[Into the Singularity] Loaded game ${gameId}, status: ${gameData.status}, full data:`, gameData);

            // Handle different game statuses
            if (gameData.status === 'PENDING' || gameData.status === 'pending') {
                loading = false;
            } else if (gameData.status === 'ACTIVE' || gameData.status === 'active') {
                if (!$gameState) {
                    const stateResponse = await fetch(`/api/game/${gameId}/state`);
                    if (stateResponse.ok) {
                        const stateData = (await stateResponse.json()) as { gameState?: unknown };
                        if (stateData?.gameState && gameId) {
                            const playerId = loadGameCreator(gameId)?.playerId ?? null;
                            initializeGameState(stateData.gameState as GameStateData, playerId);
                        }
                    }
                }
                loading = false;
            } else if (gameData.status === 'COMPLETED' || gameData.status === 'completed') {
                if (!$gameState) {
                    const stateResponse = await fetch(`/api/game/${gameId}/state`);
                    if (stateResponse.ok) {
                        const stateData = (await stateResponse.json()) as { gameState?: unknown };
                        if (stateData?.gameState && gameId) {
                            const playerId = loadGameCreator(gameId)?.playerId ?? null;
                            initializeGameState(stateData.gameState as GameStateData, playerId);
                        }
                    }
                }
                loading = false;
            } else {
                console.warn(`[Into the Singularity] Unknown game status: ${gameData.status}, showing game anyway`);
                // If we have gameData, show it anyway (might be a status we don't recognize)
                loading = false;
            }
        } catch (err) {
            console.error(`[Into the Singularity] Error loading game ${gameId}:`, err);
            error = err instanceof Error ? err.message : 'Failed to load game';
            loading = false;
        }
    }

    async function handleGameStarted() {
        console.log('[GamePage] Game started event received, reloading game data');
        // Reload to show GameView
        await loadGame();
    }

    function handleGameLeft() {
        goto('/');
    }
</script>

{#if loading}
    <div class="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div>Loading game...</div>
    </div>
{:else if error}
    <div class="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div class="text-center">
            <div class="text-red-400 mb-4">{error}</div>
            <div class="text-sm text-gray-400">Redirecting to lobby...</div>
        </div>
    </div>
{:else if gameData && (gameData.status === 'PENDING' || gameData.status === 'pending') && gameId}
    <WaitingRoom 
        gameId={gameId} 
        initialGame={gameData}
        on:gameStarted={handleGameStarted}
        on:gameLeft={handleGameLeft}
    />
{:else if gameData && (gameData.status === 'ACTIVE' || gameData.status === 'active')}
    <GameView />
{:else if gameData}
    <!-- Game exists but status is unknown - try to show GameView anyway -->
    <GameView />
{:else}
    <div class="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div class="text-center">
            <div class="text-red-400 mb-4">Game not found</div>
            <button 
                class="px-4 py-2 bg-blue-600 rounded-lg hover:bg-blue-700"
                onclick={() => goto('/')}
            >
                Return to Lobby
            </button>
        </div>
    </div>
{/if}
