<script lang="ts">
    import { onMount, onDestroy, tick } from 'svelte';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
    import type { LandingAction } from '$lib/game/mechanics/LandingHandler';
    import type { AiAction } from '$lib/server/ai/AiDecisionMaker';
    import { WebSocketClient } from 'multiplayer-framework/client';
    import { logger } from 'multiplayer-framework/shared';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import { processNewMovementReplays, isPlayerAnimating, isPlayerInDiceRollingPhase } from '$lib/client/stores/movementAnimationStore';
    import { useAudio, SOUNDS } from '$lib/client/audio';
    import GameBoard from './board/GameBoard.svelte';
    import BuyPropertyModal from './modals/BuyPropertyModal.svelte';
    import PayRentModal from './modals/PayRentModal.svelte';
    import CardModal from './modals/CardModal.svelte';
    import AiActionBanner from './AiActionBanner.svelte';
    import type { Card } from '$lib/game/entities/gameTypes';

    let { gameId, playerId, playerSlotIndex }: {
        gameId: string;
        playerId: string;
        playerSlotIndex: number;
    } = $props();

    let gameState = $state<GalactopolyGameStateData | null>(null);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let pendingLandingAction = $state<LandingAction | null>(null);
    let showBuyPropertyModal = $state(false);
    let showPayRentModal = $state(false);
    let showCardModal = $state(false);
    let currentCard = $state<Card | null>(null);
    let hasPendingAction = $state(false);
    let aiActionQueue = $state<AiAction[]>([]);
    let currentAiBanner = $state<AiAction | null>(null);
    let currentAiPlayerSlot = $state<number | null>(null);
    let pendingDiceResult: { gameState: GalactopolyGameStateData; landingAction?: LandingAction; passedHyperwarp?: boolean } | null = null;

    let wsClient: WebSocketClient<GalactopolyGameStateData> | null = null;

    // Audio system
    const { initializeAudio, playSound } = useAudio();

    onMount(async () => {
        await initializeAudio();
        await loadGame();
        await setupWebSocket();
    });

    onDestroy(() => {
        if (wsClient) {
            wsClient.disconnect();
        }
    });

    async function setupWebSocket() {
        // Only setup WebSocket in browser (not during SSR)
        if (typeof window === 'undefined') return;

        try {
            logger.debug(`[GalactopolyGame] Setting up WebSocket for game ${gameId}, player ${playerId}`);

            wsClient = new WebSocketClient<GalactopolyGameStateData>(WEBSOCKET_CONFIG, playerId);

            await wsClient.connect(gameId);

            // The multiplayer-framework WebSocket client does not await async onGameUpdate handlers.
            // If we await inside this callback, updates can apply out-of-order (older AI messages finishing later),
            // leaving the UI "stuck" on the last AI turn until a refresh.
            // So: apply state updates synchronously, and run banner logic in a serialized async queue.
            let aiBannerWork: Promise<void> = Promise.resolve();

            const waitForPlayerAnimations = async (slotIndex: number | undefined, maxWaitMs = 10000) => {
                if (slotIndex === undefined) return;
                let waited = 0;
                while (isPlayerAnimating(slotIndex) && waited < maxWaitMs) {
                    await new Promise(resolve => setTimeout(resolve, 100));
                    waited += 100;
                }
            };

            const enqueueAiBanners = (updatedState: GalactopolyGameStateData, rawMessage?: any) => {
                if (!rawMessage?.aiActions || !Array.isArray(rawMessage.aiActions)) return;

                const actions = rawMessage.aiActions as AiAction[];
                // Filter out dice roll messages
                const filteredActions = actions.filter((action: AiAction) => {
                    if (action.type === 'none' && action.message) {
                        const lowerMessage = action.message.toLowerCase();
                        return !(lowerMessage.includes('rolls') && lowerMessage.includes('and'));
                    }
                    return true;
                });

                if (filteredActions.length === 0) return;

                // Track the AI player slot for this batch of actions
                const aiPlayerSlot = updatedState.currentPlayerSlot;

                aiBannerWork = aiBannerWork
                    .then(async () => {
                        // Wait for movement animation to complete before showing banners
                        await waitForPlayerAnimations(updatedState.currentPlayerSlot, 10000);

                        filteredActions.forEach((action: AiAction) => {
                            aiActionQueue.push(action);
                        });

                        // Set the AI player slot if this is the first banner in the queue
                        if (currentAiPlayerSlot === null) {
                            currentAiPlayerSlot = aiPlayerSlot;
                        }

                        if (!currentAiBanner) {
                            showNextAiBanner();
                        }
                    })
                    .catch(err => {
                        logger.warn('[GalactopolyGame] Failed processing AI banner queue:', err);
                    });
            };

            wsClient.onGameUpdate((updatedState, rawMessage?: any) => {
                if (!updatedState) return;

                logger.debug('[GalactopolyGame] Received gameUpdate WebSocket message', {
                    currentPlayerSlot: updatedState.currentPlayerSlot,
                    hasRolled: updatedState.hasRolled,
                    turnNumber: updatedState.turnNumber
                });

                // Process movement replays immediately (no awaits) so animations start promptly.
                if (updatedState.recentMovementReplays && updatedState.recentMovementReplays.length > 0) {
                    processNewMovementReplays(updatedState.recentMovementReplays);
                }

                // Update game state immediately (no awaits) to avoid out-of-order overwrites.
                const newState = { ...updatedState };
                if (Array.isArray(newState.mortgagedProperties)) {
                    newState.mortgagedProperties = new Set(newState.mortgagedProperties);
                }
                
                // Clear AI action queue if the turn has ended (current player is no longer the AI player)
                if (currentAiPlayerSlot !== null && newState.currentPlayerSlot !== currentAiPlayerSlot) {
                    logger.debug('[GalactopolyGame] AI turn ended, clearing action queue');
                    aiActionQueue = [];
                    currentAiPlayerSlot = null;
                    // The current banner will dismiss itself via the effect in AiActionBanner
                }
                
                gameState = newState;

                // Handle AI banners in a separate serialized async queue.
                enqueueAiBanners(updatedState, rawMessage);
            });

            wsClient.onError((err) => {
                logger.warn('[GalactopolyGame] WebSocket error:', err);
            });

            wsClient.onConnectionChange((connected) => {
                logger.debug(`[GalactopolyGame] WebSocket connection state changed: ${connected ? 'connected' : 'disconnected'}`);
            });

            wsClient.startKeepAlive();

            logger.debug('[GalactopolyGame] WebSocket setup complete');
        } catch (error) {
            logger.warn('[GalactopolyGame] WebSocket setup failed:', error);
        }
    }

    function showNextAiBanner() {
        if (aiActionQueue.length > 0) {
            const nextAction = aiActionQueue.shift();
            if (nextAction) {
                logger.debug('[GalactopolyGame] Showing next AI banner from queue:', nextAction.type, 'Remaining:', aiActionQueue.length);
                currentAiBanner = nextAction;
            } else {
                currentAiBanner = null;
            }
        } else {
            logger.debug('[GalactopolyGame] No more AI banners in queue');
            currentAiBanner = null;
        }
    }

    function handleAiBannerDismiss() {
        logger.debug('[GalactopolyGame] AI banner dismissed, showing next');
        currentAiBanner = null;
        // Show next banner immediately (no delay needed since AI turns are already spaced out)
        showNextAiBanner();
        // Clear AI player slot if queue is empty
        if (aiActionQueue.length === 0 && !currentAiBanner) {
            currentAiPlayerSlot = null;
        }
    }

    async function loadGame() {
        try {
            loading = true;
            const apiClient = new GameApiClient(gameId);
            const response = await apiClient.getGameState();
            if (response.gameState) {
                // Process any movement replays in the initial state
                if (response.gameState.recentMovementReplays && response.gameState.recentMovementReplays.length > 0) {
                    processNewMovementReplays(response.gameState.recentMovementReplays);
                }
                gameState = response.gameState;
            }
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to load game';
        } finally {
            loading = false;
        }
    }

    async function handleRollDice() {
        if (!gameState || hasPendingAction) return;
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
            let waitTime = 0;
            while (isPlayerAnimating(playerSlotIndex) && waitTime < 10000) {
                await new Promise(resolve => setTimeout(resolve, 100));
                waitTime += 100;
            }

            // Handle landing action after animation completes
            if (result.landingAction) {
                await handleLandingAction(result.landingAction, result.passedHyperwarp);
            }

            pendingDiceResult = null;
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to roll dice';
            pendingDiceResult = null;
        }
    }

    async function handleLandingAction(action: LandingAction, passedHyperwarp?: boolean) {
        pendingLandingAction = action;
        hasPendingAction = true;

        // Show notification for Hyperwarp passing
        if (passedHyperwarp && action.type !== 'hyperwarp') {
            // Hyperwarp bonus already added in movePlayer, just show notification
            // Could add a toast notification here
        }

        switch (action.type) {
            case 'buy-property':
                // Check if it's a spaceport
                if (action.space?.type === 'spaceport') {
                    await playSound(SOUNDS.SPACEPORT);
                } else {
                    await playSound(SOUNDS.PROPERTY_FOR_SALE);
                }
                if (action.propertyId && action.propertyPrice !== undefined) {
                    showBuyPropertyModal = true;
                }
                break;
            case 'pay-rent':
                // Check if it's a spaceport
                if (action.space?.type === 'spaceport') {
                    await playSound(SOUNDS.SPACEPORT);
                } else {
                    await playSound(SOUNDS.PROPERTY_OWNED);
                }
                if (action.propertyId && action.rent !== undefined) {
                    showPayRentModal = true;
                }
                break;
            case 'draw-card':
                // Draw card and show modal
                await drawAndShowCard(action.cardType || 'random-events');
                break;
            case 'go-to-jail':
                // Animation handled by GameBoard, just clear pending action
                hasPendingAction = false;
                pendingLandingAction = null;
                break;
            case 'hyperwarp':
            case 'lottery':
                // These are handled automatically, just clear pending action
                hasPendingAction = false;
                pendingLandingAction = null;
                break;
            case 'tax':
                await playSound(SOUNDS.TAX);
                // These are handled automatically, just clear pending action
                hasPendingAction = false;
                pendingLandingAction = null;
                break;
            default:
                hasPendingAction = false;
                pendingLandingAction = null;
        }
    }

    async function handleBuyProperty() {
        if (!pendingLandingAction?.propertyId) return;
        try {
            error = null;
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.buyProperty(playerId, pendingLandingAction.propertyId);
            if (result.gameState) {
                gameState = result.gameState;
            }
            showBuyPropertyModal = false;
            hasPendingAction = false;
            pendingLandingAction = null;
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to buy property';
        }
    }

    async function handleDeclineBuy() {
        showBuyPropertyModal = false;
        hasPendingAction = false;
        pendingLandingAction = null;
    }

    async function handlePayRent() {
        if (!pendingLandingAction?.propertyId) {
            console.error('Cannot pay rent: missing propertyId', pendingLandingAction);
            return;
        }
        try {
            error = null;
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.payRent(
                playerId,
                pendingLandingAction.propertyId,
                pendingLandingAction.diceRoll
            );
            if (result.gameState) {
                gameState = result.gameState;
            }
            showPayRentModal = false;
            hasPendingAction = false;
            pendingLandingAction = null;
        } catch (err) {
            console.error('Error paying rent:', err);
            error = err instanceof Error ? err.message : 'Failed to pay rent';
            // Keep modal open on error so user can see the error message
        }
    }

    async function drawAndShowCard(cardType: 'random-events' | 'social-admin') {
        try {
            error = null;
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.drawCard(playerId, cardType);
            // Play card draw sound
            if (cardType === 'random-events') {
                await playSound(SOUNDS.CARD_DRAW_RANDOM);
            } else {
                await playSound(SOUNDS.CARD_DRAW_SOCIAL);
            }
            if (result.card) {
                currentCard = result.card;
                showCardModal = true;
            }
            if (result.gameState) {
                gameState = result.gameState;
            }
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to draw card';
            hasPendingAction = false;
            pendingLandingAction = null;
        }
    }

    async function handleCardAcknowledge() {
        if (!currentCard) return;

        // If card has a move, money, or jail action, execute it now
        if (currentCard.action.type === 'move' || currentCard.action.type === 'money' || currentCard.action.type === 'jail') {
            try {
                error = null;
                const apiClient = new GameApiClient(gameId);
                const result = await apiClient.executeCardAction(playerId, currentCard);

                if (result.gameState) {
                    gameState = result.gameState;
                }

                // If it was a money action, trigger credit animation
                if (currentCard.action.type === 'money' && currentCard.action.value && currentCard.action.value < 0) {
                    // Trigger credit animation by briefly highlighting the credits display
                    // The animation will be handled by the GameInfoPanel component
                }

                // Wait for piece movement animation to complete (if move or jail action)
                if (currentCard.action.type === 'move' || currentCard.action.type === 'jail') {
                    await new Promise(resolve => setTimeout(resolve, 1500));
                } else {
                    // For money actions, wait a bit for animation
                    await new Promise(resolve => setTimeout(resolve, 800));
                }

                // Handle any landing action after movement
                if (result.landingAction) {
                    await handleLandingAction(result.landingAction, result.passedHyperwarp);
                } else {
                    // No landing action, just clear pending action
                    hasPendingAction = false;
                    pendingLandingAction = null;
                }
            } catch (err) {
                error = err instanceof Error ? err.message : 'Failed to execute card action';
            }
        } else {
            // Non-move/money/jail actions were already executed when card was drawn
            hasPendingAction = false;
            pendingLandingAction = null;
        }

        showCardModal = false;
        currentCard = null;
    }

    async function handleEndTurn() {
        if (!gameState || hasPendingAction) return;
        try {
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
            error = err instanceof Error ? err.message : 'Failed to end turn';
        }
    }

    const canAffordProperty = $derived(
        pendingLandingAction?.propertyPrice !== undefined
            ? (gameState?.playerCredits[playerSlotIndex] || 0) >= pendingLandingAction.propertyPrice
            : true
    );

    const canAffordRent = $derived(
        pendingLandingAction?.rent !== undefined
            ? (gameState?.playerCredits[playerSlotIndex] || 0) >= pendingLandingAction.rent
            : true
    );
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
                    {hasPendingAction}
                    isProcessingDice={pendingDiceResult !== null}
                />
            </div>
        </div>
    {/if}

    <!-- Modals -->
    <BuyPropertyModal
        isOpen={showBuyPropertyModal}
        propertyName={pendingLandingAction?.propertyName || ''}
        propertyPrice={pendingLandingAction?.propertyPrice || 0}
        propertyId={pendingLandingAction?.propertyId}
        canAfford={canAffordProperty}
        onbuy={handleBuyProperty}
        ondecline={handleDeclineBuy}
    />

    <PayRentModal
        isOpen={showPayRentModal}
        propertyName={pendingLandingAction?.propertyName || ''}
        rent={pendingLandingAction?.rent || 0}
        ownerSlot={pendingLandingAction?.ownerSlot}
        ownerName={pendingLandingAction?.ownerName}
        gameState={gameState}
        canAfford={canAffordRent}
        onpay={handlePayRent}
    />

    <CardModal
        isOpen={showCardModal}
        card={currentCard}
        onacknowledge={handleCardAcknowledge}
    />

    {#if currentAiBanner && gameState}
        <AiActionBanner
            action={currentAiBanner}
            gameState={gameState}
            aiPlayerSlot={currentAiPlayerSlot}
            onDismiss={handleAiBannerDismiss}
        />
    {/if}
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
        max-width: 1400px;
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

