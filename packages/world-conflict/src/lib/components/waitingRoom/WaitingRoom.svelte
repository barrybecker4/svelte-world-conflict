<script lang="ts">
    import { Button, LoadingState, AdBanner, PlayerSlotCard, WaitingRoomStatusMessage, GameInfoHeader, countOpenSlots, countActivePlayers, countTotalActiveSlots } from 'shared-ui';
    import { onMount, createEventDispatcher } from 'svelte';
    import GameSettingsDisplay from './GameSettingsDisplay.svelte';
    import { WaitingRoomManager } from './WaitingRoomManager';
    import { getPlayerConfig } from '$lib/game/constants/playerConfigs';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { GAME_CONSTANTS } from '$lib/game/constants/gameConstants';
    import type { PendingGameData } from '$lib/game/entities/gameTypes';

    const dispatch = createEventDispatcher();

    interface Props {
        gameId: string;
        initialGame?: PendingGameData | null;
    }

    let { gameId, initialGame = null }: Props = $props();

    // Use $derived to create a reactive reference that can be safely used in closures
    const currentGameId = $derived(gameId);

    let manager: WaitingRoomManager = $state(null as unknown as WaitingRoomManager);
    // Use $state for reactive variables that need to trigger $derived updates
    let game = $state<PendingGameData | null>(null);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let wsConnected = $state(false);
    let currentPlayerId = $state<number | null>(null);
    let isCreator = $state(false);

    onMount(() => {
        const gameCreator = loadGameCreator(currentGameId);
        if (gameCreator) {
            currentPlayerId = gameCreator.playerSlotIndex;
        }

        function checkIfCreator() {
            const gameCreator = loadGameCreator(currentGameId);
            if (game && gameCreator && gameCreator.playerSlotIndex !== undefined) {
                isCreator = currentPlayerId === gameCreator.playerSlotIndex;
            }
        }

        manager = new WaitingRoomManager(currentGameId, currentPlayerId);
        manager.initialize(initialGame, () => {
            // Auto-start callback when game starts via WebSocket
            dispatch('gameStarted', { gameId: currentGameId });
        });

        const unsubGame = manager.game.subscribe(value => {
            game = value;
            checkIfCreator();
        });
        const unsubLoading = manager.loading.subscribe(value => (loading = value));
        const unsubError = manager.error.subscribe(value => (error = value));
        const unsubWsConnected = manager.wsConnected.subscribe(value => (wsConnected = value));

        return () => {
            unsubGame();
            unsubLoading();
            unsubError();
            unsubWsConnected();
            manager?.destroy();
        };
    });

    function handleStartGame() {
        manager.startGame(() => {
            dispatch('gameStarted', { gameId: currentGameId });
        });
    }

    function handleLeaveGame() {
        manager.leaveGame(() => {
            dispatch('gameLeft');
        });
    }

    // Derived values using Svelte 5 runes
    const openSlotsCount = $derived(game ? countOpenSlots(game) : 0);
    const activePlayersCount = $derived(game ? countActivePlayers(game) : 0);
    const totalActiveSlots = $derived(game ? countTotalActiveSlots(game) : GAME_CONSTANTS.MAX_PLAYERS);

    // Ad configuration
    const adUnitId = $derived(import.meta.env.VITE_ADSENSE_AD_UNIT_ID || '');
    const showAds = $derived(adUnitId && !loading && game);
</script>

<div class="waiting-room-overlay">
    <div class="waiting-room-container" data-testid="waiting-room">
        <LoadingState {loading} loadingText="Loading game...">
            {#if error}
                <div class="error-message">
                    ⚠️ {error}
                </div>
            {/if}

            {#if game}
                <GameInfoHeader
                    {gameId}
                    playerCount={activePlayersCount}
                    maxPlayers={totalActiveSlots}
                    isConnected={wsConnected}
                />
            {/if}

            {#if game}
                <div class="players-section">
                    <h2>Players</h2>
                    <div class="player-slots">
                        {#each Array(4) as _, slotIndex}
                            {@const slotInfo = manager.getSlotInfo(game, slotIndex, getPlayerConfig)}
                            <PlayerSlotCard {slotIndex} {slotInfo} />
                        {/each}
                    </div>
                </div>

                <GameSettingsDisplay {game} />

                <WaitingRoomStatusMessage {openSlotsCount} {gameId} />

                <div class="action-buttons">
                        {#if isCreator && openSlotsCount > 0}
                            <Button
                                variant="success"
                                size="lg"
                                onclick={handleStartGame}
                                disabled={loading}
                                data-testid="start-game-btn"
                            >
                                Start Anyway
                            </Button>
                        {/if}
                        <Button
                            variant="danger"
                            size="lg"
                            onclick={handleLeaveGame}
                            disabled={loading}
                            data-testid="leave-game-btn"
                        >
                            Leave Game
                        </Button>
                    </div>
            {/if}
        </LoadingState>

        {#if showAds}
            <div class="ad-container">
                <AdBanner {adUnitId} adFormat="rectangle" className="waiting-room-ad" />
            </div>
        {/if}
    </div>
</div>

<style>
    .waiting-room-overlay {
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: linear-gradient(135deg, rgba(0, 0, 0, 0.9), rgba(15, 23, 42, 0.95));
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
        backdrop-filter: blur(5px);
    }

    .waiting-room-container {
        background: linear-gradient(145deg, #1e293b, #334155);
        border: 2px solid #475569;
        border-radius: 16px;
        padding: 2rem;
        width: 90%;
        max-width: 600px;
        max-height: 90vh;
        overflow-y: auto;
        color: white;
        box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
    }

    .error-message {
        background: rgba(239, 68, 68, 0.2);
        border: 1px solid #ef4444;
        border-radius: 8px;
        padding: 1rem;
        margin-bottom: 1rem;
        text-align: center;
        color: #fecaca;
    }

    .players-section {
        margin-bottom: 2rem;
    }

    .players-section h2 {
        margin: 0 0 1rem 0;
        font-size: 1.3rem;
        color: #f1f5f9;
    }

    .player-slots {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
        gap: 1rem;
    }

    .action-buttons {
        display: flex;
        justify-content: center;
        gap: 1rem;
        flex-wrap: wrap;
    }

    @media (max-width: 640px) {
        .waiting-room-container {
            width: 95%;
            padding: 1.5rem;
        }

        .player-slots {
            grid-template-columns: 1fr;
        }

        .action-buttons {
            flex-direction: column;
            align-items: center;
        }

        .action-buttons :global(button) {
            width: 100%;
            max-width: 200px;
        }
    }

    .ad-container {
        margin-top: 1.5rem;
        padding-top: 1.5rem;
        border-top: 1px solid rgba(71, 85, 105, 0.3);
        display: flex;
        justify-content: center;
    }
</style>
