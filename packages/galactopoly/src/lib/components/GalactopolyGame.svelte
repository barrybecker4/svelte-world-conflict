<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
    import type { LandingAction } from '$lib/game/mechanics/LandingHandler';
    import { processNewMovementReplays } from '$lib/client/stores/movementAnimationStore';
    import { clearEvents, playerEvents } from '$lib/client/stores/playerEventStore';
    import { get } from 'svelte/store';
    import { useAudio } from '$lib/client/audio';
    import { useLandingActions } from '$lib/composables/useLandingActions';
    import { useGameModals } from '$lib/composables/useGameModals';
    import { useGameWebSocket } from '$lib/composables/useGameWebSocket';
    import { usePropertyActions } from '$lib/composables/usePropertyActions';
    import { useGameActions } from '$lib/composables/useGameActions';
    import { useTradeActions } from '$lib/composables/useTradeActions';
    import { useAuctionActions } from '$lib/composables/useAuctionActions';
    import { useGameStateEffects } from '$lib/composables/useGameStateEffects';
    import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { logger } from 'multiplayer-framework/shared';
    import GameBoard from './board/GameBoard.svelte';
    import GameModals from './GameModals.svelte';
    import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
    import type { TradeOffer } from '$lib/game/entities/gameTypes';
    import type { AuctionState } from '$lib/game/entities/gameTypes';

    let { gameId, playerId, playerSlotIndex }: {
        gameId: string;
        playerId: string;
        playerSlotIndex: number;
    } = $props();

    let gameState = $state<GalactopolyGameStateData | null>(null);
    let loading = $state(true);
    let error = $state<string | null>(null);

    // Landing actions state
    const landingActionsState = $state({
        pendingLandingAction: null as LandingAction | null,
        hasPendingAction: false
    });

    // Modal state
    const modalState = $state({
        showBuyPropertyModal: false,
        showPayRentModal: false,
        showCardModal: false,
        currentCard: null as any,
        // Store rent payment data to avoid race conditions
        payRentData: null as { propertyId: number; diceRoll?: number } | null
    });

    // Property dialog state
    const propertyDialogState = $state({
        isOpen: false,
        propertyId: undefined as number | undefined
    });

    // Trade modal state
    const tradeModalState = $state({
        isOpen: false,
        tradeOffer: null as TradeOffer | null,
        selectedRecipientSlot: null as number | null,
        mode: 'create' as 'create' | 'view'
    });

    // Victory modal state
    let showVictoryModal = $state(false);
    let hasShownVictoryModal = $state(false);

    // Auction modal state
    let showAuctionModal = $state(false);
    
    // Elimination dialog state
    let showEliminationDialog = $state(false);
    let eliminatedPlayer = $state<{ slotIndex: number; name: string; token: string } | null>(null);
    let bankruptcyMessage = $state<string | null>(null);
    let shownEliminations = $state(new Set<number>());
    // Track eliminated players whose tokens should still be visible (until dialog dismissed or next turn)
    let visibleEliminatedPlayers = $state(new Set<number>());
    // Track previous turn number to detect turn advancement
    let previousTurnNumber = $state(0);
    
    // Game actions state
    const gameActionsState = $state({
        hasPendingAction: false,
        isProcessingEndTurn: false
    });

    // WebSocket state (kept for backward compatibility with useGameWebSocket interface)
    const websocketState = $state({});

    // Audio system
    const { initializeAudio, playSound } = useAudio();

    // Property dialog handlers
    async function handlePropertyClick(propertyId: number) {
        propertyDialogState.propertyId = propertyId;
        propertyDialogState.isOpen = true;
    }

    function delay(ms: number): Promise<void> {
        return new Promise((r) => setTimeout(r, ms));
    }

    // Helper function for refreshIfOutOfDate
    async function refreshIfOutOfDate(err: unknown): Promise<boolean> {
        const message = err instanceof Error ? err.message : '';
        const unreachable =
            message === 'Could not reach game server. Please check your connection and try again.';
        if (message === 'Not your turn' || message === 'Version conflict') {
            try {
                await loadGame();
                error = 'Game state refreshed. Please try again.';
                return true;
            } catch (refreshError) {
                throw err;
            }
        }
        if (unreachable) {
            const retryDelaysMs = [0, 2000, 5000];
            for (let i = 0; i < retryDelaysMs.length; i++) {
                if (i > 0) await delay(retryDelaysMs[i]);
                try {
                    await loadGame();
                    error = null;
                    return true;
                } catch (_) {
                    if (i < retryDelaysMs.length - 1) {
                        error = 'Connection lost. Retrying...';
                    } else {
                        return false;
                    }
                }
            }
            return false;
        }
        return false;
    }

    // Property actions using composable
    const propertyActions = usePropertyActions(
        () => gameId,
        () => playerId,
        {
            onGameStateUpdate: (newState) => { gameState = newState; },
            onError: (err) => { error = err; },
            onPropertySold: () => { propertyDialogState.isOpen = false; }
        }
    );

    // Initialize composables - handle circular dependency
    // Note: gameId and playerId are props that don't change, so capturing them is safe
    const modalCallbacks = {
        onError: (err: string) => { error = err; },
        onGameStateUpdate: (newState: GalactopolyGameStateData) => { gameState = newState; },
        onLandingAction: async (action: LandingAction, passedHyperwarp?: boolean) => {
            await landingActions.handleLandingAction(action, passedHyperwarp);
        },
        onClearPendingAction: () => {
            landingActions.clearPendingAction();
            // Clear stored rent data when pending action is cleared
            modalState.payRentData = null;
        }
    };

    // Initialize landing actions first (will reference modals via closure)
    const landingActions = useLandingActions(
        landingActionsState,
        () => { modalState.showBuyPropertyModal = true; },
        () => { 
            // Store rent payment data when showing modal to avoid race conditions
            const action = landingActionsState.pendingLandingAction;
            if (action?.propertyId) {
                modalState.payRentData = {
                    propertyId: action.propertyId,
                    diceRoll: action.diceRoll
                };
            }
            modalState.showPayRentModal = true; 
        },
        async (cardType) => {
            await modals.drawAndShowCard(cardType);
        }
    );

    // Initialize modals (needs gameId and playerId from props - these are stable)
    const modals = useGameModals(
        () => gameId,
        () => playerId,
        modalState,
        () => landingActionsState.pendingLandingAction,
        modalCallbacks
    );

    // Initialize game actions composable
    const gameActions = useGameActions(
        () => gameId,
        () => playerId,
        () => playerSlotIndex,
        () => gameState,
        gameActionsState,
        {
            onGameStateUpdate: (newState) => { gameState = newState; },
            onError: (err) => { error = err; },
            onLandingAction: async (action: LandingAction, passedHyperwarp?: boolean) => {
                await landingActions.handleLandingAction(action, passedHyperwarp);
            },
            refreshIfOutOfDate
        }
    );

    // Update gameActionsState.hasPendingAction when landingActionsState changes
    $effect(() => {
        gameActionsState.hasPendingAction = landingActionsState.hasPendingAction;
    });

    // Initialize trade actions composable
    const tradeActions = useTradeActions(
        () => gameId,
        () => playerId,
        () => gameState,
        tradeModalState,
        {
            onGameStateUpdate: (newState) => { gameState = newState; },
            onError: (err) => { error = err; }
        }
    );

    // Initialize auction actions composable
    const auctionActions = useAuctionActions(
        () => gameId,
        () => playerId,
        {
            onGameStateUpdate: (newState) => { gameState = newState; },
            onError: (err) => { error = err; }
        }
    );

    // Initialize game state effects composable
    const gameStateEffects = useGameStateEffects(
        () => gameId,
        {
            onTradeDetected: (trade: TradeOffer) => {
                tradeModalState.isOpen = true;
                tradeModalState.mode = 'view';
                tradeModalState.tradeOffer = trade;
                tradeModalState.selectedRecipientSlot = null;
            },
            onVictoryDetected: () => {
                showVictoryModal = true;
                hasShownVictoryModal = true;
            },
            onAuctionDetected: (auction: AuctionState | null) => {
                if (auction && !showAuctionModal) {
                    showAuctionModal = true;
                } else if (!auction && showAuctionModal) {
                    showAuctionModal = false;
                }
            },
            onEliminationDetected: (player: { slotIndex: number; name: string; token: string }) => {
                eliminatedPlayer = player;
                shownEliminations.add(player.slotIndex);
                
                // Look up bankruptcy message from player events (may not be there yet due to async processing)
                const events = get(playerEvents);
                const bankruptcyEvent = events.find(
                    e => e.playerSlotIndex === player.slotIndex && 
                         e.eventType === 'bankrupt'
                );
                bankruptcyMessage = bankruptcyEvent?.message || null;
                
                showEliminationDialog = true;
            },
            onGameStateUpdate: (newState) => { gameState = newState; }
        }
    );

    // Initialize websocket (needs gameId and playerId from props - these are stable)
    const websocket = useGameWebSocket(
        () => gameId,
        () => playerId,
        websocketState,
        {
            onGameStateUpdate: (newState: GalactopolyGameStateData) => { 
                // Set visibleEliminatedPlayers BEFORE updating gameState to prevent tokens from disappearing
                if (gameState) {
                    const oldState = GalactopolyGameState.fromJSON(gameState);
                    const newStateObj = GalactopolyGameState.fromJSON(newState);
                    const oldEliminated = new Set(oldState.state.eliminatedPlayers || []);
                    const newEliminated = new Set(newStateObj.state.eliminatedPlayers || []);
                    
                    // Find newly eliminated players
                    for (const slot of newEliminated) {
                        if (!oldEliminated.has(slot)) {
                            visibleEliminatedPlayers.add(slot);
                        }
                    }
                }
                gameState = newState; 
            },
            onConnectionRestored: async () => {
                try {
                    await loadGame();
                    error = null;
                } catch (e) {
                    logger.warn('[GalactopolyGame] Failed to refresh after reconnect:', e);
                }
            }
        }
    );

    onMount(async () => {
        try {
            await initializeAudio();
            await loadGame();
            // Don't await websocket setup - it can happen in background
            websocket.setupWebSocket().catch(err => {
                logger.warn('WebSocket setup failed:', err);
            });
        } catch (err) {
            logger.error('Error in onMount:', err);
            error = err instanceof Error ? err.message : 'Failed to initialize game';
            loading = false;
            throw err; // Re-throw to fail fast
        }
    });

    onDestroy(() => {
        websocket.disconnect();
    });


    async function loadGame() {
        loading = true;
        error = null;
        // Clear events from previous game
        clearEvents();
        try {
            const apiClient = new GameApiClient(gameId);
            const response = await apiClient.getGameState();
            
            if (!response) {
                throw new Error('No response from server');
            }
            
            logger.info(`[GalactopolyGame] loadGame response: status=${response.status}, hasGameState=${!!response.gameState}`);
            
            if (response.gameState) {
                // Process any movement replays in the initial state
                if (response.gameState.recentMovementReplays && response.gameState.recentMovementReplays.length > 0) {
                    processNewMovementReplays(response.gameState.recentMovementReplays);
                }
                gameState = response.gameState;
                loading = false;
            } else if (response.status === 'PENDING') {
                throw new Error('Game has not started yet');
            } else {
                throw new Error(`Game state not available - status: ${response.status}, gameState: ${response.gameState === null ? 'null' : 'undefined'}`);
            }
        } catch (err) {
            logger.error('[GalactopolyGame] Error in loadGame:', err);
            error = err instanceof Error ? err.message : 'Failed to load game';
            loading = false;
            throw err;
        }
    }

    // Set up reactive effects
    $effect(() => {
        gameStateEffects.setupTradeEffect(
            () => gameState,
            playerSlotIndex,
            () => tradeModalState.isOpen
        )();
    });

    $effect(() => {
        gameStateEffects.setupVictoryEffect(
            () => gameState,
            playerSlotIndex,
            () => hasShownVictoryModal
        )();
    });

    $effect(() => {
        gameStateEffects.setupAuctionEffect(
            () => gameState,
            auctionActions.handleEndAuction
        )();
    });

    $effect(() => {
        gameStateEffects.setupEliminationEffect(
            () => gameState,
            () => shownEliminations
        )();
    });

    // Subscribe to playerEvents to update bankruptcy message when it arrives (handles async event processing)
    $effect(() => {
        if (!eliminatedPlayer) return;
        
        const unsubscribe = playerEvents.subscribe(events => {
            // Look for bankruptcy event for the eliminated player
            const bankruptcyEvent = events.find(
                e => e.playerSlotIndex === eliminatedPlayer?.slotIndex && 
                     e.eventType === 'bankrupt'
            );
            if (bankruptcyEvent && bankruptcyEvent.message && !bankruptcyMessage) {
                bankruptcyMessage = bankruptcyEvent.message;
            }
        });
        
        return unsubscribe;
    });

    // Clear visible eliminated players when turn advances
    $effect(() => {
        const currentTurnNumber = gameState?.turnNumber ?? 0;
        if (currentTurnNumber > previousTurnNumber) {
            // Turn advanced - clear all visible eliminated players
            visibleEliminatedPlayers.clear();
        }
        previousTurnNumber = currentTurnNumber;
    });

    const canAffordProperty = $derived(
        landingActionsState.pendingLandingAction?.propertyPrice !== undefined
            ? (gameState?.playerCredits[playerSlotIndex] || 0) >= landingActionsState.pendingLandingAction.propertyPrice
            : true
    );

    const canAffordRent = $derived(
        landingActionsState.pendingLandingAction?.rent !== undefined
            ? (gameState?.playerCredits[playerSlotIndex] || 0) >= landingActionsState.pendingLandingAction.rent
            : true
    );

    // Get active auction from game state
    const activeAuction = $derived.by(() => {
        if (!gameState) return null;
        const state = GalactopolyGameState.fromJSON(gameState);
        return state.state.activeAuction ?? null;
    });

    // Get pending dice result
    const pendingDiceResult = $derived(gameActions.getPendingDiceResult());
</script>

<div class="game-container" data-testid="game-interface">
    {#if loading}
        <div class="loading">Loading game...</div>
    {:else if error}
        <div class="error">Error: {error}</div>
    {:else if gameState}
        <div class="game-layout">
            <div class="board-section">
                <GameBoard
                    {gameState}
                    visibleEliminatedPlayers={visibleEliminatedPlayers}
                    {playerSlotIndex}
                    onRollDice={gameActions.handleRollDice}
                    onEndTurn={gameActions.handleEndTurn}
                    onJailAction={gameActions.handleJailAction}
                    onBankrupt={gameActions.handleBankrupt}
                    onTrade={tradeActions.handleTrade}
                    hasPendingAction={landingActionsState.hasPendingAction}
                    isProcessingDice={pendingDiceResult !== null}
                    isProcessingEndTurn={gameActionsState.isProcessingEndTurn}
                    onPropertyClick={handlePropertyClick}
                />
            </div>
        </div>
    {/if}

    <GameModals
        showBuyPropertyModal={modalState.showBuyPropertyModal}
        showPayRentModal={modalState.showPayRentModal}
        showCardModal={modalState.showCardModal}
        currentCard={modalState.currentCard}
        {propertyDialogState}
        {tradeModalState}
        {showVictoryModal}
        {showAuctionModal}
        {gameState}
        {playerSlotIndex}
        pendingLandingAction={landingActionsState.pendingLandingAction}
        {canAffordProperty}
        {canAffordRent}
        {activeAuction}
        onBuyProperty={modals.handleBuyProperty}
        onDeclineBuy={modals.handleDeclineBuy}
        onPayRent={modals.handlePayRent}
        onCardAcknowledge={modals.handleCardAcknowledge}
        onPropertyDialogClose={() => { propertyDialogState.isOpen = false; }}
        onPropertyMortgage={propertyActions.handleMortgage}
        onPropertyUnmortgage={propertyActions.handleUnmortgage}
        onPropertyBuildColony={propertyActions.handleBuildColony}
        onPropertyBuildCity={propertyActions.handleBuildCity}
        onPropertySellBuilding={propertyActions.handleSellBuilding}
        onPropertySell={propertyActions.handleSellProperty}
        onTradeClose={() => { 
            tradeModalState.isOpen = false;
        }}
        onTradeOffer={tradeActions.handleTradeOffer}
        onTradeAccept={tradeActions.handleTradeAccept}
        onTradeReject={tradeActions.handleTradeReject}
        onTradeNegotiate={tradeActions.handleTradeNegotiate}
        onVictoryModalClose={() => { showVictoryModal = false; }}
        onAuctionBid={auctionActions.handleAuctionBid}
        onAuctionPass={auctionActions.handleAuctionPass}
        onAuctionEnd={auctionActions.handleEndAuction}
        showEliminationDialog={showEliminationDialog}
        eliminatedPlayer={eliminatedPlayer}
        bankruptcyMessage={bankruptcyMessage}
        onEliminationDialogClose={() => { 
            // Remove from visible eliminated players when dialog is dismissed
            const playerToRemove = eliminatedPlayer;
            showEliminationDialog = false;
            eliminatedPlayer = null;
            bankruptcyMessage = null;
            if (playerToRemove) {
                visibleEliminatedPlayers.delete(playerToRemove.slotIndex);
            }
        }}
    />
</div>

<style>
    .game-container {
        min-height: 100vh;
        padding: 0.5rem;
        display: flex;
        flex-direction: column;
    }

    .game-layout {
        display: flex;
        flex-direction: column;
        width: 100%;
        flex: 1;
        min-height: 0;
        margin: 0 auto;
    }

    .board-section {
        width: 100%;
        display: flex;
        justify-content: center;
        align-items: center;
        flex: 1;
        min-height: 0;
    }

    .loading, .error {
        text-align: center;
        padding: 2rem;
        font-size: 1.25rem;
    }

    .error {
        color: #dc2626;
    }
</style>
