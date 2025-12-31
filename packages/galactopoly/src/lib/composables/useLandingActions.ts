/**
 * Composable for handling landing actions
 */
import type { LandingAction } from '$lib/game/mechanics/LandingHandler';
import { useAudio, SOUNDS } from '$lib/client/audio';

export interface UseLandingActionsState {
    pendingLandingAction: LandingAction | null;
    hasPendingAction: boolean;
}

export interface UseLandingActionsReturn extends UseLandingActionsState {
    handleLandingAction: (action: LandingAction, passedHyperwarp?: boolean) => Promise<void>;
    clearPendingAction: () => void;
    setPendingAction: (action: LandingAction) => void;
}

/**
 * Play sound for a landing action
 */
async function playLandingSound(action: LandingAction, playSound: (sound: string) => Promise<void>): Promise<void> {
    switch (action.type) {
        case 'buy-property':
            // Check if it's a spaceport
            if (action.space?.type === 'spaceport') {
                await playSound(SOUNDS.SPACEPORT);
            } else {
                await playSound(SOUNDS.PROPERTY_FOR_SALE);
            }
            break;
        case 'pay-rent':
            // Check if it's a spaceport
            if (action.space?.type === 'spaceport') {
                await playSound(SOUNDS.SPACEPORT);
            } else {
                await playSound(SOUNDS.PROPERTY_OWNED);
            }
            break;
        case 'tax':
            await playSound(SOUNDS.TAX);
            break;
        default:
            // No sound for other action types
            break;
    }
}

/**
 * Handle buy property action
 */
function handleBuyPropertyAction(
    action: LandingAction,
    onShowModal: () => void
): void {
    if (action.propertyId && action.propertyPrice !== undefined) {
        onShowModal();
    }
}

/**
 * Handle pay rent action
 */
function handlePayRentAction(
    action: LandingAction,
    onShowModal: () => void
): void {
    if (action.propertyId && action.rent !== undefined) {
        onShowModal();
    }
}

/**
 * Handle draw card action
 */
async function handleDrawCardAction(
    action: LandingAction,
    onDrawCard: (cardType: 'random-events' | 'social-admin') => Promise<void>
): Promise<void> {
    await onDrawCard(action.cardType || 'random-events');
}

/**
 * Handle actions that clear immediately
 */
function handleAutoAction(
    action: LandingAction,
    clearAction: () => void
): void {
    // These are handled automatically, just clear pending action
    clearAction();
}

/**
 * Composable for managing landing actions
 * Returns state and handlers that should be used with $state in the component
 */
export function useLandingActions(
    state: UseLandingActionsState,
    onShowBuyPropertyModal: () => void,
    onShowPayRentModal: () => void,
    onDrawCard: (cardType: 'random-events' | 'social-admin') => Promise<void>
): Omit<UseLandingActionsReturn, 'pendingLandingAction' | 'hasPendingAction'> {
    const { playSound } = useAudio();

    const clearPendingAction = () => {
        state.hasPendingAction = false;
        state.pendingLandingAction = null;
    };

    const setPendingAction = (action: LandingAction) => {
        state.pendingLandingAction = action;
        state.hasPendingAction = true;
    };

    const handleLandingAction = async (action: LandingAction, passedHyperwarp?: boolean): Promise<void> => {
        setPendingAction(action);

        // Show notification for Hyperwarp passing
        if (passedHyperwarp && action.type !== 'hyperwarp') {
            // Hyperwarp bonus already added in movePlayer, just show notification
            // Could add a toast notification here
        }

        // Play sound for the action
        await playLandingSound(action, playSound);

        // Handle action based on type
        switch (action.type) {
            case 'buy-property':
                handleBuyPropertyAction(action, onShowBuyPropertyModal);
                break;
            case 'pay-rent':
                handlePayRentAction(action, onShowPayRentModal);
                break;
            case 'draw-card':
                await handleDrawCardAction(action, onDrawCard);
                break;
            case 'go-to-jail':
                // Animation handled by GameBoard, just clear pending action
                clearPendingAction();
                break;
            case 'hyperwarp':
            case 'lottery':
                // These are handled automatically, just clear pending action
                clearPendingAction();
                break;
            case 'tax':
                // These are handled automatically, just clear pending action
                clearPendingAction();
                break;
            default:
                clearPendingAction();
        }
    };

    return {
        handleLandingAction,
        clearPendingAction,
        setPendingAction
    };
}

