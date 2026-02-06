<script lang="ts">
    import { LoadingState, Button } from 'shared-ui';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import WaitingRoom from '$lib/components/waitingRoom/WaitingRoom.svelte';
    import WorldConflictGame from '$lib/components/WorldConflictGame.svelte';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';

    let gameState = 'loading'; // 'loading', 'waiting', 'playing', 'error'
    let game: any = null;
    let currentPlayer: any = null;
    let error: string | null = null;
    let loading = true;
    let prevGameId: string | null = null;

    // Reload when gameId param changes (e.g. new game after leaving). SvelteKit reuses
    // the same component when only the param changes, so onMount does not run again.
    $: gameIdParam = $page.params.gameId as string;
    $: if (typeof window !== 'undefined' && gameIdParam && gameIdParam !== prevGameId) {
        prevGameId = gameIdParam;
        loadGameData();
    }

    async function loadGameData() {
        const gameId = $page.params.gameId as string;
        loading = true;
        error = null;
        gameState = 'loading';
        try {
            currentPlayer = loadGameCreator(gameId);

            // Load game state
            const apiClient = new GameApiClient(gameId);
            const data = await apiClient.getGameState();

            // Only apply if we're still on the same game (avoid stale load overwriting new game)
            if ($page.params.gameId !== gameId) {
                return;
            }

            game = data;

            if (game.status === 'PENDING') {
                // For PENDING games, show waiting room even without player data
                // The waiting room will handle auto-join if needed
                gameState = 'waiting';
            } else if (game.status === 'ACTIVE') {
                // For ACTIVE games, player data is required
                if (!currentPlayer) {
                    throw new Error('Player data not found. Please rejoin the game.');
                }
                gameState = 'playing';
            } else {
                throw new Error(`Unexpected game status: ${game.status}`);
            }
        } catch (err) {
            if ($page.params.gameId !== gameId) return;
            error = err instanceof Error ? err.message : String(err);
            gameState = 'error';
        } finally {
            if ($page.params.gameId === gameId) {
                loading = false;
            }
        }
    }

    function handleRetry() {
        loadGameData();
    }

    function handleReturnHome() {
        goto('/');
    }

    function handleGameStarted(event: CustomEvent) {
        // Refresh game data to get the latest state
        loadGameData();
    }

    function handleGameLeft() {
        goto('/');
    }
</script>

<LoadingState
    {loading}
    {error}
    loadingText="Loading game..."
    containerClass="fullscreen"
    showRetry={true}
    onretry={handleRetry}
>
    {#snippet errorActions()}
        <Button variant="primary" onclick={handleReturnHome}>Return to Home</Button>
    {/snippet}
    {#snippet children()}
        {#if gameState === 'waiting'}
            {#key gameIdParam}
                <WaitingRoom
                    gameId={gameIdParam}
                    initialGame={game}
                    on:gameStarted={handleGameStarted}
                    on:gameLeft={handleGameLeft}
                />
            {/key}
        {:else if gameState === 'playing'}
            {#key gameIdParam}
                <WorldConflictGame
                    gameId={gameIdParam}
                    playerId={currentPlayer.playerId}
                    playerSlotIndex={currentPlayer.playerSlotIndex}
                />
            {/key}
        {/if}
    {/snippet}
</LoadingState>
