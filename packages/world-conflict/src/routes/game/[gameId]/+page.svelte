<script lang="ts">
    import { onMount } from 'svelte';
    import { LoadingState, Button } from 'shared-ui';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import WaitingRoom from '#lib/components/waitingRoom/WaitingRoom.svelte';
    import WorldConflictGame from '#lib/components/WorldConflictGame.svelte';
    import { loadGameCreator } from '#lib/client/stores/clientStorage.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';

    let gameState = $state('loading'); // 'loading', 'waiting', 'playing', 'error'
    let game: any = $state(null);
    let currentPlayer: any = $state(null);
    let error: string | null = $state(null);
    let loading = $state(true);
    let rematchArriveSentForGameId: string | null = $state(null);
    let loadedGameId = $state<string | null>(null);

    const gameIdParam = $derived(page.params.gameId as string);

    onMount(() => {
        if (gameIdParam) {
            loadedGameId = gameIdParam;
            void loadGameData();
        }
    });

    $effect(() => {
        const id = gameIdParam;
        if (!id || loadedGameId === null || id === loadedGameId) return;
        loadedGameId = id;
        game = null;
        currentPlayer = null;
        error = null;
        gameState = 'loading';
        loading = true;
        rematchArriveSentForGameId = null;
        void loadGameData();
    });

    async function loadGameData() {
        const gameId = page.params.gameId as string;
        loading = true;
        error = null;
        gameState = 'loading';
        try {
            currentPlayer = loadGameCreator(gameId);

            const apiClient = new GameApiClient(gameId);
            const data = await apiClient.getGameState();

            if (page.params.gameId !== gameId) {
                return;
            }

            game = data;

            if (game.status === 'PENDING') {
                gameState = 'waiting';
            } else if (game.status === 'ACTIVE') {
                if (!currentPlayer) {
                    throw new Error('Player data not found. Please rejoin the game.');
                }
                gameState = 'playing';
            } else if (game.status === 'COMPLETED') {
                if (!currentPlayer) {
                    throw new Error('Player data not found. Please rejoin the game.');
                }
                gameState = 'playing';
            } else {
                throw new Error(`Unexpected game status: ${game.status}`);
            }
        } catch (err) {
            if (page.params.gameId !== gameId) return;
            error = err instanceof Error ? err.message : String(err);
            gameState = 'error';
        } finally {
            if (page.params.gameId === gameId) {
                loading = false;
            }
        }
    }

    function handleRetry() {
        void loadGameData();
    }

    function handleReturnHome() {
        goto('/');
    }

    function handleGameStarted() {
        void loadGameData();
    }

    function handleGameLeft() {
        goto('/?view=lobby');
    }

    $effect(() => {
        if (gameState !== 'waiting' || game?.status !== 'PENDING' || game.rematchArrivedSlots === undefined) {
            return;
        }
        const id = gameIdParam;
        const creator = currentPlayer;
        if (!id || rematchArriveSentForGameId === id || !creator || typeof creator.playerSlotIndex !== 'number') {
            return;
        }
        rematchArriveSentForGameId = id;
        void new GameApiClient(id)
            .arrive(creator.playerSlotIndex)
            .then(result => {
                if (result.started) void loadGameData();
            })
            .catch(() => {
                rematchArriveSentForGameId = null;
            });
    });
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
                    onGameStarted={handleGameStarted}
                    onGameLeft={handleGameLeft}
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
