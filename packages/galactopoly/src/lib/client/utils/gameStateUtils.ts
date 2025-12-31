/**
 * Utility functions for game state management
 */
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import { isPlayerAnimating } from '$lib/client/stores/movementAnimationStore';

/**
 * Normalize game state by converting mortgagedProperties array to Set
 */
export function normalizeGameState(state: GalactopolyGameStateData): GalactopolyGameStateData {
    const newState = { ...state };
    if (Array.isArray(newState.mortgagedProperties)) {
        newState.mortgagedProperties = new Set(newState.mortgagedProperties);
    }
    return newState;
}

/**
 * Wait for player animations to complete
 */
export async function waitForPlayerAnimations(
    slotIndex: number | undefined,
    maxWaitMs = 10000
): Promise<void> {
    if (slotIndex === undefined) return;
    let waited = 0;
    while (isPlayerAnimating(slotIndex) && waited < maxWaitMs) {
        await new Promise(resolve => setTimeout(resolve, 100));
        waited += 100;
    }
}

