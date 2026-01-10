<script lang="ts">
    import { page } from '$app/stores';
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { gameState } from '$lib/stores/gameState';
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
            console.log(`[Into the Singularity] Loaded game ${gameId}, status: ${gameData.status}`);

            if (gameData.status === 'PENDING') {
                loading = false;
            } else if (gameData.status === 'ACTIVE') {
                // Load game state if needed
                if (!$gameState) {
                    // Try to load game state
                    const stateResponse = await fetch(`/api/game/${gameId}/state`);
                    if (stateResponse.ok) {
                        const stateData = await stateResponse.json();
                        // Initialize game state store if needed
                        // For now, GameView will handle loading
                    }
                }
                loading = false;
            } else {
                error = 'Game not found or completed';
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
{:else if gameData?.status === 'PENDING' && gameId}
    <WaitingRoom 
        gameId={gameId} 
        initialGame={gameData}
        on:gameStarted={handleGameStarted}
        on:gameLeft={handleGameLeft}
    />
{:else if gameData?.status === 'ACTIVE'}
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
