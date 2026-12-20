<script lang="ts">
    import { LoadingState } from 'shared-ui';
    import { onMount } from 'svelte';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import WaitingRoom from '#lib/components/waitingRoom/WaitingRoom.svelte';
    import GalactopolyGame from '#lib/components/GalactopolyGame.svelte';
    import { loadGameCreator } from '#lib/client/stores/clientStorage.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { logger } from 'multiplayer-framework/shared';

    let gameState = $state('loading'); // 'loading', 'waiting', 'playing', 'error'
    let game: any = $state(null);
    let currentPlayer: any = $state(null);
    let error: string | null = $state(null);
    let loading = $state(true);
    let rematchArriveSentForGameId: string | null = $state(null);
    let gameIdParam = $state(page.params.gameId as string);

    onMount(async () => {
        await loadGameData();
    });

    $effect(() => {
        const id = page.params.gameId as string;
        if (id && id !== gameIdParam) {
            gameIdParam = id;
            rematchArriveSentForGameId = null;
            void loadGameData();
        }
    });

    async function loadGameData() {
        try {
            loading = true;
            error = null;

            const gameId = page.params.gameId as string;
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
            } else if (game.status === 'COMPLETED') {
                if (!currentPlayer) {
                    throw new Error('Player data not found. Please rejoin the game.');
                }
                if (!game.gameState) {
                    throw new Error('Completed game is missing state.');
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
        goto('/?view=lobby');
    }

    $effect(() => {
        if (gameState !== 'waiting' || game?.status !== 'PENDING' || game.rematchArrivedSlots === undefined) {
            return;
        }
        const id = page.params.gameId as string;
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

<LoadingState {loading} {error} loadingText="Loading game..." containerClass="fullscreen">
    {#if gameState === 'waiting'}
        <WaitingRoom
            gameId={page.params.gameId as string}
            initialGame={game}
            onGameStarted={handleGameStarted}
            onGameLeft={handleGameLeft}
        />
    {:else if gameState === 'playing'}
        {#key page.params.gameId}
            <GalactopolyGame
                gameId={page.params.gameId as string}
                playerId={currentPlayer.playerId}
                playerSlotIndex={currentPlayer.playerSlotIndex}
            />
        {/key}
    {/if}
</LoadingState>
