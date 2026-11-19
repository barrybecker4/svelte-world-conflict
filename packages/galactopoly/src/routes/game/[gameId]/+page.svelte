<script lang="ts">
    import { LoadingState } from 'shared-ui';
    import { onMount } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import WaitingRoom from '#lib/components/waitingRoom/WaitingRoom.svelte';
    import GalactopolyGame from '#lib/components/GalactopolyGame.svelte';
    import { loadGameCreator } from '#lib/client/stores/clientStorage.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { logger } from 'multiplayer-framework/shared';

    let gameState = 'loading'; // 'loading', 'waiting', 'playing', 'error'
    let game: any = null;
    let currentPlayer: any = null;
    let error: string | null = null;
    let loading = true;

    onMount(async () => {
        await loadGameData();
    });

    async function loadGameData() {
        try {
            loading = true;
            error = null;

            const gameId = $page.params.gameId as string;
            if (!gameId) {
                throw new Error('Game ID is required');
            }

            currentPlayer = loadGameCreator(gameId);

            const apiClient = new GameApiClient(gameId);
            game = await apiClient.getGameState();

            if (!game) {
                throw new Error('Failed to load game data');
            }

            logger.debug(`[+page.svelte] Loaded game: status=${game.status}, hasGameState=${!!game.gameState}`);

            if (game.status === 'PENDING') {
                // For PENDING games, show waiting room even without player data
                // The waiting room will handle auto-join if needed
                gameState = 'waiting';
            } else if (game.status === 'ACTIVE') {
                // For ACTIVE games, player data is required
                if (!currentPlayer) {
                    throw new Error('Player data not found. Please rejoin the game.');
                }
                // Verify gameState is available for ACTIVE games
                if (!game.gameState) {
                    throw new Error(
                        'Game is active but game state is missing. The game may still be initializing. Please refresh the page.'
                    );
                }
                gameState = 'playing';
            } else {
                throw new Error(`Unexpected game status: ${game.status}`);
            }
        } catch (err) {
            logger.error('Error loading game data:', err);
            error = err instanceof Error ? err.message : String(err);
            gameState = 'error';
        } finally {
            loading = false;
        }
    }

    function handleGameStarted() {
        loadGameData();
    }

    function handleGameLeft() {
        goto('/');
    }
</script>

<LoadingState {loading} {error} loadingText="Loading game..." containerClass="fullscreen">
    {#if gameState === 'waiting'}
        <WaitingRoom
            gameId={$page.params.gameId as string}
            initialGame={game}
            on:gameStarted={handleGameStarted}
            on:gameLeft={handleGameLeft}
        />
    {:else if gameState === 'playing'}
        {#key $page.params.gameId}
            <GalactopolyGame
                gameId={$page.params.gameId as string}
                playerId={currentPlayer.playerId}
                playerSlotIndex={currentPlayer.playerSlotIndex}
            />
        {/key}
    {/if}
</LoadingState>
