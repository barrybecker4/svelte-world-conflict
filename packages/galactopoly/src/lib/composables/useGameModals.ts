/**
 * Composable for managing game modals
 */
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import type { LandingAction } from '$lib/game/mechanics/LandingHandler';
import type { Card } from '$lib/game/entities/gameTypes';
import { GameApiClient } from '$lib/client/gameController/GameApiClient';
import { useAudio, SOUNDS } from '$lib/client/audio';
import { waitForPlayerAnimations } from '$lib/client/utils/gameStateUtils';
import { addEvent } from '$lib/client/stores/playerEventStore';
import { 
    createBuyPropertyEvent, 
    createPayRentEvent, 
    createDrawCardEvent,
    getPlayerBySlot 
} from '$lib/client/utils/eventDetection';

export interface UseGameModalsState {
    showBuyPropertyModal: boolean;
    showPayRentModal: boolean;
    showCardModal: boolean;
    currentCard: Card | null;
}

export interface UseGameModalsCallbacks {
    onError: (error: string) => void;
    onGameStateUpdate: (gameState: GalactopolyGameStateData) => void;
    onLandingAction: (action: LandingAction, passedHyperwarp?: boolean) => Promise<void>;
    onClearPendingAction: () => void;
}

export interface UseGameModalsReturn {
    handleBuyProperty: () => Promise<void>;
    handleDeclineBuy: () => void;
    handlePayRent: () => Promise<void>;
    handleCardAcknowledge: () => Promise<void>;
    drawAndShowCard: (cardType: 'random-events' | 'social-admin') => Promise<void>;
}

/**
 * Execute card action API call
 */
async function executeCardAction(
    gameId: string,
    playerId: string,
    card: Card,
    onError: (error: string) => void,
    onGameStateUpdate: (gameState: GalactopolyGameStateData) => void
): Promise<{ gameState?: GalactopolyGameStateData; landingAction?: LandingAction; passedHyperwarp?: boolean } | null> {
    try {
        const apiClient = new GameApiClient(gameId);
        const result = await apiClient.executeCardAction(playerId, card);
        
        if (result.gameState) {
            onGameStateUpdate(result.gameState);
        }
        
        return result;
    } catch (err) {
        onError(err instanceof Error ? err.message : 'Failed to execute card action');
        return null;
    }
}

/**
 * Handle card action result
 */
async function handleCardActionResult(
    result: { gameState?: GalactopolyGameStateData; landingAction?: LandingAction; passedHyperwarp?: boolean } | null,
    card: Card,
    playerSlotIndex: number | undefined,
    onLandingAction: (action: LandingAction, passedHyperwarp?: boolean) => Promise<void>,
    onClearPendingAction: () => void
): Promise<void> {
    if (!result) return;

    // Wait for piece movement animation to complete (if move or jail action)
    if (card.action.type === 'move' || card.action.type === 'jail') {
        // Wait for the actual animation to complete, with a fallback timeout
        if (playerSlotIndex !== undefined) {
            await waitForPlayerAnimations(playerSlotIndex, 5000);
        } else {
            // Fallback to fixed timeout if player slot is not available
            await new Promise(resolve => setTimeout(resolve, 1500));
        }
    } else {
        // For money actions, wait a bit for animation
        await new Promise(resolve => setTimeout(resolve, 800));
    }

    // Handle any landing action after movement
    if (result.landingAction) {
        await onLandingAction(result.landingAction, result.passedHyperwarp);
    } else {
        // No landing action, just clear pending action
        onClearPendingAction();
    }
}

/**
 * Composable for managing game modals
 */
export function useGameModals(
    getGameId: () => string,
    getPlayerId: () => string,
    state: UseGameModalsState,
    getPendingLandingAction: () => LandingAction | null,
    callbacks: UseGameModalsCallbacks
): UseGameModalsReturn {
    const { playSound } = useAudio();

    const handleBuyProperty = async (): Promise<void> => {
        const pendingLandingAction = getPendingLandingAction();
        if (!pendingLandingAction?.propertyId) return;
        try {
            callbacks.onError('');
            const gameId = getGameId();
            const playerId = getPlayerId();
            const playerSlotIndex = parseInt(playerId, 10);
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.buyProperty(playerId, pendingLandingAction.propertyId);
            if (result.gameState) {
                // Add event for buying property
                const player = getPlayerBySlot(result.gameState, playerSlotIndex);
                if (player && pendingLandingAction.propertyName && pendingLandingAction.propertyPrice !== undefined) {
                    const event = createBuyPropertyEvent(
                        playerSlotIndex,
                        player.name,
                        player.token,
                        pendingLandingAction.propertyName,
                        pendingLandingAction.propertyPrice
                    );
                    addEvent(event);
                }
                callbacks.onGameStateUpdate(result.gameState);
            }
            state.showBuyPropertyModal = false;
            callbacks.onClearPendingAction();
        } catch (err) {
            callbacks.onError(err instanceof Error ? err.message : 'Failed to buy property');
        }
    };

    const handleDeclineBuy = (): void => {
        state.showBuyPropertyModal = false;
        callbacks.onClearPendingAction();
    };

    const handlePayRent = async (): Promise<void> => {
        const pendingLandingAction = getPendingLandingAction();
        if (!pendingLandingAction?.propertyId) {
            console.error('Cannot pay rent: missing propertyId', pendingLandingAction);
            return;
        }
        try {
            callbacks.onError('');
            const gameId = getGameId();
            const playerId = getPlayerId();
            const playerSlotIndex = parseInt(playerId, 10);
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.payRent(
                playerId,
                pendingLandingAction.propertyId,
                pendingLandingAction.diceRoll
            );
            if (result.gameState) {
                // Add event for paying rent
                const player = getPlayerBySlot(result.gameState, playerSlotIndex);
                if (player && pendingLandingAction.ownerName && pendingLandingAction.rent !== undefined) {
                    const event = createPayRentEvent(
                        playerSlotIndex,
                        player.name,
                        player.token,
                        pendingLandingAction.ownerName,
                        pendingLandingAction.rent,
                        pendingLandingAction.propertyName
                    );
                    addEvent(event);
                }
                callbacks.onGameStateUpdate(result.gameState);
            }
            state.showPayRentModal = false;
            callbacks.onClearPendingAction();
        } catch (err) {
            console.error('Error paying rent:', err);
            callbacks.onError(err instanceof Error ? err.message : 'Failed to pay rent');
            // Keep modal open on error so user can see the error message
        }
    };

    const drawAndShowCard = async (cardType: 'random-events' | 'social-admin'): Promise<void> => {
        try {
            callbacks.onError('');
            const gameId = getGameId();
            const playerId = getPlayerId();
            const playerSlotIndex = parseInt(playerId, 10);
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.drawCard(playerId, cardType);
            // Play card draw sound
            if (cardType === 'random-events') {
                await playSound(SOUNDS.CARD_DRAW_RANDOM);
            } else {
                await playSound(SOUNDS.CARD_DRAW_SOCIAL);
            }
            if (result.card) {
                state.currentCard = result.card;
                state.showCardModal = true;
            }
            if (result.gameState) {
                // Add event for drawing card
                const player = getPlayerBySlot(result.gameState, playerSlotIndex);
                if (player) {
                    const event = createDrawCardEvent(
                        playerSlotIndex,
                        player.name,
                        player.token,
                        cardType
                    );
                    addEvent(event);
                }
                callbacks.onGameStateUpdate(result.gameState);
            }
        } catch (err) {
            callbacks.onError(err instanceof Error ? err.message : 'Failed to draw card');
            callbacks.onClearPendingAction();
        }
    };

    const handleCardAcknowledge = async (): Promise<void> => {
        if (!state.currentCard) return;

        // Store card reference before closing modal
        const card = state.currentCard;
        const playerId = getPlayerId();
        const playerSlotIndex = parseInt(playerId, 10);

        // Close modal immediately when user clicks button (before executing action)
        // This ensures the user sees the action being executed
        state.showCardModal = false;
        state.currentCard = null;

        // If card has a move, money, or jail action, execute it now
        if (card.action.type === 'move' || card.action.type === 'money' || card.action.type === 'jail') {
            const gameId = getGameId();
            const result = await executeCardAction(
                gameId,
                playerId,
                card,
                callbacks.onError,
                callbacks.onGameStateUpdate
            );

            // If it was a money action, trigger credit animation
            if (card.action.type === 'money' && card.action.value && card.action.value < 0) {
                // Trigger credit animation by briefly highlighting the credits display
                // The animation will be handled by the GameInfoPanel component
            }

            await handleCardActionResult(
                result,
                card,
                isNaN(playerSlotIndex) ? undefined : playerSlotIndex,
                callbacks.onLandingAction,
                callbacks.onClearPendingAction
            );
        } else {
            // Non-move/money/jail actions were already executed when card was drawn
            callbacks.onClearPendingAction();
        }
    };

    return {
        handleBuyProperty,
        handleDeclineBuy,
        handlePayRent,
        handleCardAcknowledge,
        drawAndShowCard
    };
}

