/**
 * Composable for negative credits timer logic
 * Note: This composable returns derived values that should be used in a component with $derived
 */
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';

export interface UseNegativeCreditsTimerReturn {
    hasNegativeCredits: boolean;
    negativeCreditsTimer: number | null;
    NEGATIVE_CREDITS_TIMEOUT_MS: number;
}

/**
 * Creates derived values for negative credits timer
 * The component should use $derived to calculate timeRemaining and timeRemainingFormatted
 * based on the returned values and a currentTime state
 */
export function useNegativeCreditsTimer(
    gameState: GalactopolyGameStateData,
    currentTurnSlotIndex: number,
    playerSlotIndex: number
): UseNegativeCreditsTimerReturn {
    const NEGATIVE_CREDITS_TIMEOUT_MS = GALACTOPOLY_CONSTANTS.NEGATIVE_CREDITS_TIMEOUT_MS;

    // Check if current player has negative credits
    const hasNegativeCredits = currentTurnSlotIndex === playerSlotIndex &&
        (gameState.playerCredits?.[playerSlotIndex] || 0) < 0;

    // Get timer for negative credits
    const negativeCreditsTimer = hasNegativeCredits
        ? (gameState.negativeCreditsTimer?.[playerSlotIndex] || null)
        : null;

    return {
        hasNegativeCredits,
        negativeCreditsTimer,
        NEGATIVE_CREDITS_TIMEOUT_MS
    };
}
