<script lang="ts">
    import { onMount, onDestroy, tick } from 'svelte';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
    import type { LandingAction } from '$lib/game/mechanics/LandingHandler';
    import { processNewMovementReplays, isPlayerAnimating } from '$lib/client/stores/movementAnimationStore';
    import { useAudio, SOUNDS } from '$lib/client/audio';
    import { waitForPlayerAnimations } from '$lib/client/utils/gameStateUtils';
    import { useLandingActions } from '$lib/composables/useLandingActions';
    import { useGameModals } from '$lib/composables/useGameModals';
    import { useGameWebSocket } from '$lib/composables/useGameWebSocket';
    import { usePropertyActions } from '$lib/composables/usePropertyActions';
    import { addEvent } from '$lib/client/stores/playerEventStore';
    import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
    import GameBoard from './board/GameBoard.svelte';
    import BuyPropertyModal from './modals/BuyPropertyModal.svelte';
    import PayRentModal from './modals/PayRentModal.svelte';
    import CardModal from './modals/CardModal.svelte';
    import PropertyDialog from './modals/PropertyDialog.svelte';
    import TradeModal from './modals/TradeModal.svelte';
    import VictoryModal from './modals/VictoryModal.svelte';
    import AuctionModal from './modals/AuctionModal.svelte';
    import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
    import type { TradeOffer } from '$lib/game/entities/gameTypes';
    import { AuctionManager } from '$lib/game/mechanics/AuctionManager';

    let { gameId, playerId, playerSlotIndex }: {
        gameId: string;
        playerId: string;
        playerSlotIndex: number;
    } = $props();

    let gameState = $state<GalactopolyGameStateData | null>(null);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let pendingDiceResult = $state<{ gameState: GalactopolyGameStateData; landingAction?: LandingAction; passedHyperwarp?: boolean } | null>(null);
    let isProcessingEndTurn = $state(false);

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

    // WebSocket state (kept for backward compatibility with useGameWebSocket interface)
    const websocketState = $state({});

    // Audio system
    const { initializeAudio, playSound } = useAudio();

    // Property dialog handlers
    async function handlePropertyClick(propertyId: number) {
        propertyDialogState.propertyId = propertyId;
        propertyDialogState.isOpen = true;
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

    // Initialize websocket (needs gameId and playerId from props - these are stable)
    const websocket = useGameWebSocket(
        () => gameId,
        () => playerId,
        websocketState,
        {
            onGameStateUpdate: (newState: GalactopolyGameStateData) => { gameState = newState; }
        }
    );

    onMount(async () => {
        try {
            await initializeAudio();
            await loadGame();
            // Don't await websocket setup - it can happen in background
            websocket.setupWebSocket().catch(err => {
                console.warn('WebSocket setup failed:', err);
            });
        } catch (err) {
            console.error('Error in onMount:', err);
            error = err instanceof Error ? err.message : 'Failed to initialize game';
            loading = false;
        }
    });

    // Poll for expired negative credits timers
    const NEGATIVE_CREDITS_TIMEOUT_MS = GALACTOPOLY_CONSTANTS.NEGATIVE_CREDITS_TIMEOUT_MS;
    let timerCheckInterval: ReturnType<typeof setInterval> | null = null;

    async function checkAndAutoBankrupt() {
        const currentState = gameState;
        if (!currentState || currentState.status !== 'ACTIVE') return;
        
        const currentPlayer = currentState.players.find(p => p.slotIndex === currentState.currentPlayerSlot);
        if (!currentPlayer || currentPlayer.isAI) return; // Only check for human players
        
        const playerSlot = currentPlayer.slotIndex;
        const credits = currentState.playerCredits?.[playerSlot] ?? 0;
        const timer = currentState.negativeCreditsTimer?.[playerSlot];
        
        if (credits < 0 && timer) {
            const elapsed = Date.now() - timer;
            if (elapsed >= NEGATIVE_CREDITS_TIMEOUT_MS) {
                // Timer expired - auto-bankrupt
                try {
                    const apiClient = new GameApiClient(gameId);
                    await apiClient.bankrupt(playerId);
                    // Reload game state to reflect bankruptcy
                    await loadGame();
                } catch (err) {
                    console.error('Error auto-bankrupting player:', err);
                }
            }
        }
    }

    // Set up polling for timer checks (every 5 seconds)
    onMount(() => {
        timerCheckInterval = setInterval(() => {
            checkAndAutoBankrupt();
        }, 5000);
    });

    onDestroy(() => {
        websocket.disconnect();
        if (timerCheckInterval) {
            clearInterval(timerCheckInterval);
        }
    });


    async function loadGame() {
        try {
            loading = true;
            error = null;
            const apiClient = new GameApiClient(gameId);
            const response = await apiClient.getGameState();
            
            if (!response) {
                throw new Error('No response from server');
            }
            
            if (response.gameState) {
                // Process any movement replays in the initial state
                if (response.gameState.recentMovementReplays && response.gameState.recentMovementReplays.length > 0) {
                    processNewMovementReplays(response.gameState.recentMovementReplays);
                }
                gameState = response.gameState;
            } else if (response.status === 'PENDING') {
                error = 'Game has not started yet';
            } else {
                error = 'Game state not available';
            }
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to load game';
            console.error('Error loading game:', err);
        } finally {
            loading = false;
        }
    }

    async function refreshIfOutOfDate(err: unknown): Promise<boolean> {
        const message = err instanceof Error ? err.message : '';
        // If the server says it's not our turn (or we hit a version conflict), refresh once.
        if (message === 'Not your turn' || message === 'Version conflict') {
            try {
                await loadGame();
            } catch {
                // ignore; we'll fall through to show the original error
                return false;
            }
            error = 'Game state refreshed. Please try again.';
            return true;
        }
        return false;
    }

    async function handleRollDice() {
        if (!gameState || landingActionsState.hasPendingAction) {
            if (landingActionsState.hasPendingAction) {
                console.warn('Cannot roll dice: pending action not resolved', landingActionsState.pendingLandingAction);
            }
            return;
        }
        try {
            error = null;
            // Play dice roll sound
            await playSound(SOUNDS.DICE_ROLL);
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.rollDice(playerId);

            // Store result for after animation
            pendingDiceResult = result;

            // Process movement replays BEFORE updating game state
            // This ensures the animation state is set before the reactive statement runs
            if (result.gameState?.recentMovementReplays && result.gameState.recentMovementReplays.length > 0) {
                processNewMovementReplays(result.gameState.recentMovementReplays);
                // Wait for Svelte to process the store update so reactive statements see it
                await tick();
            }

            // Update game state immediately - dice roll happens instantly
            if (result.gameState) {
                gameState = result.gameState;
            }

            // Wait for piece movement animation to complete
            await waitForPlayerAnimations(playerSlotIndex, 10000);

            // Handle landing action after animation completes
            if (result.landingAction) {
                await landingActions.handleLandingAction(result.landingAction, result.passedHyperwarp);
            }

            pendingDiceResult = null;
        } catch (err) {
            // If this was caused by a stale read or version conflict, refresh and let the user retry.
            if (await refreshIfOutOfDate(err)) {
                pendingDiceResult = null;
                return;
            }
            error = err instanceof Error ? err.message : 'Failed to roll dice';
            pendingDiceResult = null;
        }
    }


    async function handleEndTurn() {
        if (!gameState || landingActionsState.hasPendingAction || isProcessingEndTurn) return;
        try {
            isProcessingEndTurn = true;
            error = null;
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.endTurn(playerId);

            // Process movement replays before updating game state
            // This ensures animations start before the game state updates
            if (result.gameState?.recentMovementReplays && result.gameState.recentMovementReplays.length > 0) {
                processNewMovementReplays(result.gameState.recentMovementReplays);
                // Wait for Svelte to process the store update so reactive statements see it
                await tick();
            }

            // Update game state - animation store will control visual position during animation
            if (result.gameState) {
                gameState = result.gameState;
            }
        } catch (err) {
            if (await refreshIfOutOfDate(err)) return;
            error = err instanceof Error ? err.message : 'Failed to end turn';
        } finally {
            isProcessingEndTurn = false;
        }
    }

    async function handleJailAction(action: 'pay' | 'use-card' | 'roll-doubles') {
        if (!gameState || landingActionsState.hasPendingAction) return;
        try {
            error = null;
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.jailAction(playerId, action);

            // Process movement replays BEFORE updating game state
            // This ensures the animation state is set before the reactive statement runs
            if (result.gameState?.recentMovementReplays && result.gameState.recentMovementReplays.length > 0) {
                processNewMovementReplays(result.gameState.recentMovementReplays);
                // Wait for Svelte to process the store update so reactive statements see it
                await tick();
            }

            // Update game state
            if (result.gameState) {
                if (result.playerEvent) {
                    // Handle both single event and array of events
                    if (Array.isArray(result.playerEvent)) {
                        for (const event of result.playerEvent) {
                            addEvent(event);
                        }
                    } else {
                        addEvent(result.playerEvent);
                    }
                }
                gameState = result.gameState;
            }

            // Wait for piece movement animation to complete (if movement occurred)
            if (result.landingAction) {
                await waitForPlayerAnimations(playerSlotIndex, 10000);
                
                // Handle landing action after animation completes
                await landingActions.handleLandingAction(result.landingAction, result.passedHyperwarp);
            }
        } catch (err) {
            if (await refreshIfOutOfDate(err)) return;
            error = err instanceof Error ? err.message : 'Failed to execute jail action';
        }
    }

    async function handleBankrupt() {
        if (!gameState) return;
        try {
            error = null;
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.bankrupt(playerId);

            // Update game state
            if (result.gameState) {
                gameState = result.gameState;
            }
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to declare bankruptcy';
        }
    }

    async function handleTrade() {
        if (!gameState) return;
        console.log('[GalactopolyGame] handleTrade called, opening modal');
        console.log('[GalactopolyGame] Before: tradeModalState.isOpen =', tradeModalState.isOpen);
        tradeModalState.isOpen = true;
        tradeModalState.mode = 'create';
        tradeModalState.tradeOffer = null;
        tradeModalState.selectedRecipientSlot = null;
        console.log('[GalactopolyGame] After: tradeModalState.isOpen =', tradeModalState.isOpen);
    }

    async function handleTradeOffer(offer: {
        recipientSlot: number;
        initiatorProperties: number[];
        recipientProperties: number[];
        initiatorMoney: number;
        recipientMoney: number;
    }) {
        if (!gameState) return;
        try {
            error = null;
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.offerTrade(
                playerId,
                offer.recipientSlot,
                offer.initiatorProperties,
                offer.recipientProperties,
                offer.initiatorMoney,
                offer.recipientMoney
            );

            if (result.gameState) {
                gameState = result.gameState;
            }
            tradeModalState.isOpen = false;
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to offer trade';
        }
    }

    async function handleTradeAccept(tradeId: string) {
        if (!gameState) return;
        try {
            error = null;
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.acceptTrade(playerId, tradeId);

            if (result.gameState) {
                gameState = result.gameState;
            }
            tradeModalState.isOpen = false;
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to accept trade';
        }
    }

    async function handleTradeReject(tradeId: string) {
        if (!gameState) return;
        try {
            error = null;
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.rejectTrade(playerId, tradeId);

            if (result.gameState) {
                gameState = result.gameState;
            }
            tradeModalState.isOpen = false;
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to reject trade';
        }
    }

    async function handleTradeNegotiate(
        tradeId: string,
        offer: {
            newInitiatorProperties: number[];
            newRecipientProperties: number[];
            newInitiatorMoney: number;
            newRecipientMoney: number;
        }
    ) {
        if (!gameState) return;
        try {
            error = null;
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.negotiateTrade(
                playerId,
                tradeId,
                offer.newInitiatorProperties,
                offer.newRecipientProperties,
                offer.newInitiatorMoney,
                offer.newRecipientMoney
            );

            if (result.gameState) {
                gameState = result.gameState;
            }
            tradeModalState.isOpen = false;
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to negotiate trade';
        }
    }

    // Check for pending trades when game state updates
    $effect(() => {
        if (!gameState) return;
        const state = GalactopolyGameState.fromJSON(gameState);
        const pendingTrades = state.getPlayerTrades(playerSlotIndex);
        
        console.log('[GalactopolyGame] Trade check effect running. Pending trades:', pendingTrades.length, 'Modal open:', tradeModalState.isOpen);
        
        // Check if there's a trade where we're the recipient
        const incomingTrade = pendingTrades.find(t => t.recipientSlot === playerSlotIndex && t.status === 'pending');
        if (incomingTrade && !tradeModalState.isOpen) {
            console.log('[GalactopolyGame] Opening modal for incoming trade');
            tradeModalState.isOpen = true;
            tradeModalState.mode = 'view';
            tradeModalState.tradeOffer = incomingTrade;
            tradeModalState.selectedRecipientSlot = null;
        }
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

    // Check for active auction and show modal
    $effect(() => {
        if (!gameState) return;
        
        const state = GalactopolyGameState.fromJSON(gameState);
        const activeAuction = state.state.activeAuction;
        
        // Show auction modal if there's an active auction
        if (activeAuction && !showAuctionModal) {
            showAuctionModal = true;
        } else if (!activeAuction && showAuctionModal) {
            // Close modal when auction ends
            showAuctionModal = false;
        }
    });

    // Check for victory condition
    $effect(() => {
        if (!gameState) return;
        
        const state = GalactopolyGameState.fromJSON(gameState);
        const isGameComplete = state.isGameComplete();
        const winner = state.endResult;
        
        // Show victory modal if game is complete, winner is a player (not DRAWN_GAME), 
        // winner matches current player, and we haven't shown it yet
        if (isGameComplete && 
            winner && 
            winner !== 'DRAWN_GAME' && 
            typeof winner === 'object' &&
            winner.slotIndex === playerSlotIndex &&
            !hasShownVictoryModal) {
            showVictoryModal = true;
            hasShownVictoryModal = true;
        }
    });

    function handleVictoryModalClose() {
        showVictoryModal = false;
    }

    async function handleAuctionBid(amount: number) {
        if (!gameState) return;
        try {
            error = null;
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.placeAuctionBid(playerId, amount);
            
            if (result?.gameState) {
                gameState = result.gameState;
            }
            if (result?.playerEvent) {
                addEvent(result.playerEvent);
            }
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to place bid';
            throw err; // Re-throw so modal can handle it
        }
    }

    async function handleAuctionPass() {
        if (!gameState) return;
        try {
            error = null;
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.passOnAuction(playerId);
            
            if (result?.gameState) {
                gameState = result.gameState;
            }
            if (result?.playerEvent) {
                addEvent(result.playerEvent);
            }
            // If auction ended, the modal will close automatically via the reactive effect
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to pass on auction';
            throw err; // Re-throw so modal can handle it
        }
    }

    // Poll for auction expiration
    let auctionCheckInterval: ReturnType<typeof setInterval> | null = null;

    $effect(() => {
        if (!gameState) {
            if (auctionCheckInterval) {
                clearInterval(auctionCheckInterval);
                auctionCheckInterval = null;
            }
            return;
        }

        const state = GalactopolyGameState.fromJSON(gameState);
        const activeAuction = state.state.activeAuction;

        if (activeAuction) {
            // Start polling to check if auction should end
            if (!auctionCheckInterval) {
                auctionCheckInterval = setInterval(async () => {
                    if (!gameState) return;
                    const currentState = GalactopolyGameState.fromJSON(gameState);
                    if (!currentState.state.activeAuction) {
                        if (auctionCheckInterval) {
                            clearInterval(auctionCheckInterval);
                            auctionCheckInterval = null;
                        }
                        return;
                    }

                    // Check if auction should end
                    if (AuctionManager.checkAuctionExpired(currentState)) {
                        try {
                            const apiClient = new GameApiClient(gameId);
                            const result = await apiClient.endAuction();
                            if (result?.gameState) {
                                gameState = result.gameState;
                            }
                            if (result?.playerEvent) {
                                addEvent(result.playerEvent);
                            }
                        } catch (err) {
                            console.warn('Failed to end auction:', err);
                        }
                    }
                }, 1000); // Check every second
            }
        } else {
            // No active auction, clear interval
            if (auctionCheckInterval) {
                clearInterval(auctionCheckInterval);
                auctionCheckInterval = null;
            }
        }
    });

    onDestroy(() => {
        if (auctionCheckInterval) {
            clearInterval(auctionCheckInterval);
        }
    });

    // Get active auction from game state
    const activeAuction = $derived.by(() => {
        if (!gameState) return null;
        const state = GalactopolyGameState.fromJSON(gameState);
        return state.state.activeAuction ?? null;
    });
</script>

<div class="game-container">
    {#if loading}
        <div class="loading">Loading game...</div>
    {:else if error}
        <div class="error">Error: {error}</div>
    {:else if gameState}
        <div class="game-layout">
            <div class="board-section">
                <GameBoard
                    {gameState}
                    {playerSlotIndex}
                    onRollDice={handleRollDice}
                    onEndTurn={handleEndTurn}
                    onJailAction={handleJailAction}
                    onBankrupt={handleBankrupt}
                    onTrade={handleTrade}
                    hasPendingAction={landingActionsState.hasPendingAction}
                    isProcessingDice={pendingDiceResult !== null}
                    isProcessingEndTurn={isProcessingEndTurn}
                    onPropertyClick={handlePropertyClick}
                />
            </div>
        </div>
    {/if}

    <!-- Modals -->
    <BuyPropertyModal
        isOpen={modalState.showBuyPropertyModal}
        propertyName={landingActionsState.pendingLandingAction?.propertyName || ''}
        propertyPrice={landingActionsState.pendingLandingAction?.propertyPrice || 0}
        propertyId={landingActionsState.pendingLandingAction?.propertyId}
        canAfford={canAffordProperty}
        onbuy={modals.handleBuyProperty}
        ondecline={modals.handleDeclineBuy}
    />

    <PayRentModal
        isOpen={modalState.showPayRentModal}
        propertyName={landingActionsState.pendingLandingAction?.propertyName || ''}
        rent={landingActionsState.pendingLandingAction?.rent || 0}
        ownerSlot={landingActionsState.pendingLandingAction?.ownerSlot}
        ownerName={landingActionsState.pendingLandingAction?.ownerName}
        propertyId={landingActionsState.pendingLandingAction?.propertyId}
        {gameState}
        canAfford={canAffordRent}
        onpay={modals.handlePayRent}
    />

    <CardModal
        isOpen={modalState.showCardModal}
        card={modalState.currentCard}
        onacknowledge={modals.handleCardAcknowledge}
    />

    <PropertyDialog
        isOpen={propertyDialogState.isOpen}
        propertyId={propertyDialogState.propertyId}
        {gameState}
        {playerSlotIndex}
        onclose={() => { propertyDialogState.isOpen = false; }}
        onMortgage={propertyActions.handleMortgage}
        onUnmortgage={propertyActions.handleUnmortgage}
        onBuildColony={propertyActions.handleBuildColony}
        onBuildCity={propertyActions.handleBuildCity}
        onSellBuilding={propertyActions.handleSellBuilding}
        onSellProperty={propertyActions.handleSellProperty}
    />

    <TradeModal
        isOpen={tradeModalState.isOpen}
        {gameState}
        {playerSlotIndex}
        tradeOffer={tradeModalState.tradeOffer}
        selectedRecipientSlot={tradeModalState.selectedRecipientSlot}
        onclose={() => { 
            console.log('[GalactopolyGame] TradeModal onclose called, current isOpen:', tradeModalState.isOpen);
            // Force reactivity by reassigning the entire object
            tradeModalState.isOpen = false;
            console.log('[GalactopolyGame] Set tradeModalState.isOpen to false');
        }}
        onoffer={handleTradeOffer}
        onaccept={handleTradeAccept}
        onreject={handleTradeReject}
        onnegotiate={handleTradeNegotiate}
    />

    {#if gameState}
        {@const state = GalactopolyGameState.fromJSON(gameState)}
        {@const winner = state.endResult}
        {#if winner && winner !== 'DRAWN_GAME' && typeof winner === 'object'}
            <VictoryModal
                isOpen={showVictoryModal}
                winner={winner}
                onClose={handleVictoryModalClose}
            />
        {/if}
    {/if}

    <AuctionModal
        isOpen={showAuctionModal}
        auction={activeAuction}
        {gameState}
        {playerSlotIndex}
        onbid={handleAuctionBid}
        onpass={handleAuctionPass}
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
