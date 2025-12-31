/**
 * Utility functions for game state management
 */
import { isPlayerAnimating } from '$lib/client/stores/movementAnimationStore';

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

