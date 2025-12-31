<script lang="ts">
    import { LoadingState } from 'shared-ui';
    import { onMount } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import WaitingRoom from '$lib/components/waitingRoom/WaitingRoom.svelte';
    import GalactopolyGame from '$lib/components/GalactopolyGame.svelte';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';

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
            if (!currentPlayer) {
                console.warn('No player data found, redirecting to lobby');
                await goto('/');
                return;
            }

            const apiClient = new GameApiClient(gameId);
            game = await apiClient.getGameState();

            if (!game) {
                throw new Error('Failed to load game data');
            }

            if (game.status === 'PENDING') {
                gameState = 'waiting';
            } else if (game.status === 'ACTIVE') {
                gameState = 'playing';
            } else {
                throw new Error(`Unexpected game status: ${game.status}`);
            }
        } catch (err) {
            console.error('Error loading game data:', err);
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

<LoadingState
    {loading}
    {error}
    loadingText="Loading game..."
    containerClass="fullscreen"
>
    {#if gameState === 'waiting'}
        <WaitingRoom
            gameId={$page.params.gameId as string}
            initialGame={game}
            on:gameStarted={handleGameStarted}
            on:gameLeft={handleGameLeft}
        />
    {:else if gameState === 'playing'}
        <GalactopolyGame
            gameId={$page.params.gameId as string}
            playerId={currentPlayer.playerId}
            playerSlotIndex={currentPlayer.playerSlotIndex}
        />
    {/if}
</LoadingState>
