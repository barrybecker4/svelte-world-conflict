/**
 * Composable for managing game modals
 */
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import type { LandingAction } from '$lib/game/mechanics/LandingHandler';
import type { Card } from '$lib/game/entities/gameTypes';
import { createApiClient, handleGameStateApiCall } from './utils/apiHelpers';
import { useAudio, SOUNDS } from '$lib/client/audio';
import { waitForPlayerAnimations } from '$lib/client/utils/gameStateUtils';
import { addEvent } from '$lib/client/stores/playerEventStore';

export interface UseGameModalsState {
    showBuyPropertyModal: boolean;
    showPayRentModal: boolean;
    showCardModal: boolean;
    currentCard: Card | null;
    // Store rent payment data to avoid race conditions when pending action is cleared
    payRentData: { propertyId: number; diceRoll?: number } | null;
}

export interface UseGameModalsCallbacks {
    onError: (error: string) => void;
    onGameStateUpdate: (gameState: GalactopolyGameStateData) => void;
    onLandingAction: (action: LandingAction, passedHyperwarp?: boolean) => Promise<void>;
    onClearPendingAction: () => void;
}

export interface UseGameModalsReturn {
    handleBuyProperty: () => Promise<void>;
    handleDeclineBuy: () => Promise<void>;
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
    const apiClient = createApiClient(gameId);
    return await handleGameStateApiCall(
        () => apiClient.executeCardAction(playerId, card),
        onError,
        onGameStateUpdate,
        'Failed to execute card action'
    );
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
        
        const gameId = getGameId();
        const playerId = getPlayerId();
        const apiClient = createApiClient(gameId);
        
        const result = await handleGameStateApiCall(
            () => apiClient.buyProperty(playerId, pendingLandingAction.propertyId),
            callbacks.onError,
            callbacks.onGameStateUpdate,
            'Failed to buy property'
        );
        
        if (result?.playerEvent) {
            addEvent(result.playerEvent);
        }
        if (result?.gameState) {
            state.showBuyPropertyModal = false;
            callbacks.onClearPendingAction();
        }
    };

    const handleDeclineBuy = async (): Promise<void> => {
        const pendingLandingAction = getPendingLandingAction();
        // Clear pending action FIRST before closing modal to ensure state is updated
        callbacks.onClearPendingAction();
        state.showBuyPropertyModal = false;

        if (!pendingLandingAction?.propertyId) return;

        try {
            const gameId = getGameId();
            const playerId = getPlayerId();
            const apiClient = createApiClient(gameId);
            const result = await apiClient.declineProperty(playerId, pendingLandingAction.propertyId);
            if (result?.playerEvent) addEvent(result.playerEvent);
        } catch (err) {
            // Non-fatal: declining doesn't affect game state, but we want best-effort event broadcast
            console.warn('Failed to broadcast decline-property event:', err);
        }
    };

    const handlePayRent = async (): Promise<void> => {
        // Try to get propertyId from stored rent data first (to avoid race conditions),
        // then fall back to pending landing action
        let propertyId: number | undefined;
        let diceRoll: number | undefined;
        
        if (state.payRentData?.propertyId) {
            propertyId = state.payRentData.propertyId;
            diceRoll = state.payRentData.diceRoll;
        } else {
            const pendingLandingAction = getPendingLandingAction();
            propertyId = pendingLandingAction?.propertyId;
            diceRoll = pendingLandingAction?.diceRoll;
        }
        
        if (!propertyId) {
            console.error('Cannot pay rent: missing propertyId', { 
                payRentData: state.payRentData, 
                pendingAction: getPendingLandingAction() 
            });
            return;
        }
        
        const gameId = getGameId();
        const playerId = getPlayerId();
        const apiClient = createApiClient(gameId);
        
        const result = await handleGameStateApiCall(
            () => apiClient.payRent(
                playerId,
                propertyId,
                diceRoll
            ),
            callbacks.onError,
            callbacks.onGameStateUpdate,
            'Failed to pay rent'
        );
        
        if (result?.playerEvent) {
            addEvent(result.playerEvent);
        }
        if (result?.gameState) {
            state.showPayRentModal = false;
            state.payRentData = null; // Clear stored data
            callbacks.onClearPendingAction();
        } else if (!result) {
            // Keep modal open on error so user can see the error message
            console.error('Error paying rent');
        }
    };

    const drawAndShowCard = async (cardType: 'random-events' | 'social-admin'): Promise<void> => {
        const gameId = getGameId();
        const playerId = getPlayerId();
        const apiClient = createApiClient(gameId);
        
        const result = await handleGameStateApiCall(
            () => apiClient.drawCard(playerId, cardType),
            callbacks.onError,
            callbacks.onGameStateUpdate,
            'Failed to draw card'
        );
        
        if (!result) {
            callbacks.onClearPendingAction();
            return;
        }
        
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
        if (result.playerEvent) {
            addEvent(result.playerEvent);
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
