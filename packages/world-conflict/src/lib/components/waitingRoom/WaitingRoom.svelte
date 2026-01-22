<script lang="ts">
    import { Button, LoadingState, AdBanner, PlayerSlotCard, WaitingRoomStatusMessage, GameInfoHeader, NameInput, countOpenSlots, countActivePlayers, countTotalActiveSlots } from 'shared-ui';
    import { onMount, createEventDispatcher } from 'svelte';
    import GameSettingsDisplay from './GameSettingsDisplay.svelte';
    import { WaitingRoomManager } from './WaitingRoomManager';
    import { getPlayerConfig } from '$lib/game/constants/playerConfigs';
    import { loadGameCreator, loadPlayerName, savePlayerName, saveGameCreator } from '$lib/client/stores/clientStorage';
    import { GAME_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { logger } from 'multiplayer-framework/shared';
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
    let playerName = $state('');
    let joinLoading = $state(false);
    let joinError = $state<string | null>(null);

    onMount(() => {
        const gameCreator = loadGameCreator(currentGameId);
        if (gameCreator) {
            currentPlayerId = gameCreator.playerSlotIndex;
        }

        const storedName = loadPlayerName();
        if (storedName) {
            playerName = storedName;
        }

        function checkIfCreator() {
            const gameCreator = loadGameCreator(currentGameId);
            if (game && gameCreator && gameCreator.isCreator && currentPlayerId !== null) {
                isCreator = currentPlayerId === gameCreator.playerSlotIndex;
            } else {
                isCreator = false;
            }
        }

        // Initial check if we already have creator info
        if (gameCreator && gameCreator.isCreator && currentPlayerId !== null) {
            isCreator = currentPlayerId === gameCreator.playerSlotIndex;
        } else {
            isCreator = false;
        }

        manager = new WaitingRoomManager(currentGameId, currentPlayerId);
        manager.initialize(initialGame, () => {
            // Auto-start callback when game starts via WebSocket
            dispatch('gameStarted', { gameId: currentGameId });
        });

        const unsubGame = manager.game.subscribe(value => {
            game = value;
            checkIfCreator();
            
            // If we navigated here via Quick Join (no stored slot), claim an open slot.
            // Wait for game to load first so we can check for open slots
            if (currentPlayerId === null && playerName && value && !joinLoading) {
                attemptJoin(playerName);
            }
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

    async function attemptJoin(name: string) {
        if (joinLoading) return;
        joinError = null;
        joinLoading = true;

        try {
            const slots = game?.pendingConfiguration?.playerSlots ?? [];
            const openSlot = slots.find((s: any) => s.type === 'Open');

            if (!openSlot) {
                joinError = 'This game has no open slots.';
                return;
            }

            const apiClient = new GameApiClient(currentGameId);
            const result = await apiClient.joinGame(name, openSlot.slotIndex);
            
            if (!result.player) {
                joinError = 'Failed to join game';
                return;
            }

            currentPlayerId = result.player.slotIndex;
            isCreator = false;
            // Don't save game creator info when joining - only the creator saves it when creating the game

            // Refresh game state - if game auto-started, WebSocket will notify us
            await manager.loadGameState({ showLoading: false });
            
            // Check if game started (status changed to ACTIVE)
            const updatedGame = manager.game;
            let gameStatus: string | null = null;
            const unsubscribe = updatedGame.subscribe(value => {
                if (value) gameStatus = value.status;
            });
            unsubscribe();
            
            if (gameStatus === 'ACTIVE') {
                dispatch('gameStarted', { gameId: currentGameId });
                return;
            }
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to join game';
            joinError = message;
            logger.error('[WaitingRoom] Error joining game:', err);
        } finally {
            joinLoading = false;
        }
    }

    function handleNameSubmit(event: CustomEvent<{ name: string }>) {
        const { name } = event.detail;
        playerName = name;
        savePlayerName(name);
        attemptJoin(name);
    }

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

    // Clean up empty AdSense containers periodically
    $effect(() => {
        if (typeof window === 'undefined') return;
        
        const cleanup = () => {
            const adContainer = document.querySelector('.ad-container');
            if (adContainer) {
                const emptyHosts = adContainer.querySelectorAll('div[id^="aswift_"][id$="_host"]');
                emptyHosts.forEach(host => {
                    const iframe = host.querySelector('iframe');
                    if (!iframe || iframe.offsetHeight === 0) {
                        host.remove();
                    }
                });
                
                // Hide container if it's now empty or only has empty AdSense containers
                if (adContainer.children.length === 0 || 
                    (adContainer.children.length === 1 && adContainer.querySelector('div[id^="aswift_"]'))) {
                    (adContainer as HTMLElement).style.display = 'none';
                }
            }
        };

        // Run cleanup after a delay to catch AdSense containers
        const timer = setTimeout(cleanup, 2000);
        const interval = setInterval(cleanup, 3000);

        return () => {
            clearTimeout(timer);
            clearInterval(interval);
        };
    });
</script>

<div class="waiting-room-overlay">
    <div class="waiting-room-container" data-testid="waiting-room">
        <LoadingState {loading} loadingText="Loading game...">
            {#if error}
                <div class="error-message">
                    ⚠️ {error}
                </div>
            {/if}

            {#if joinError}
                <div class="error-message">
                    ⚠️ {joinError}
                </div>
            {/if}

            {#if currentPlayerId === null}
                <div class="join-container">
                    <NameInput
                        value={playerName}
                        title="Join this game"
                        placeholder="Player name..."
                        buttonText={joinLoading ? 'Joining...' : 'Join'}
                        loading={joinLoading}
                        error={joinError}
                        autofocus={true}
                        on:submit={handleNameSubmit}
                    />
                </div>
            {/if}

            {#if game}
                <GameInfoHeader
                    gameId={currentGameId}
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

                <WaitingRoomStatusMessage {openSlotsCount} gameId={currentGameId} />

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
        padding: 1.5rem;
        padding-bottom: 1rem;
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
        padding: 0.75rem;
        margin-bottom: 0.75rem;
        text-align: center;
        color: #fecaca;
    }

    .players-section {
        margin-bottom: 1.25rem;
    }

    .players-section h2 {
        margin: 0 0 0.75rem 0;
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
        margin-top: 0.5rem;
        margin-bottom: 0;
    }

    .join-container {
        margin-bottom: 1rem;
        padding: 0.75rem;
        border: 1px solid rgba(148, 163, 184, 0.25);
        border-radius: 12px;
        background: rgba(2, 6, 23, 0.35);
    }

    @media (max-width: 640px) {
        .waiting-room-container {
            width: 95%;
            padding: 1.25rem;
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
        display: flex;
        justify-content: center;
        margin-top: 1rem;
    }

    /* Hide ad container when it's empty (ad failed to load) */
    .ad-container:empty {
        display: none;
        margin: 0;
        padding: 0;
        border: none;
    }

    /* Hide empty AdSense iframes that may be created */
    .ad-container :global(div[id^="aswift_"][id$="_host"]) {
        min-height: 0 !important;
    }

    .ad-container :global(div[id^="aswift_"][id$="_host"]:empty),
    .ad-container :global(div[id^="aswift_"][id$="_host"]:not(:has(iframe))) {
        display: none !important;
        height: 0 !important;
        width: 0 !important;
        min-height: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
    }
</style>
