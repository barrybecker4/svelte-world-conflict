/**
 * Utility functions for game state management
 */
import { isPlayerAnimating } from '$lib/client/stores/movementAnimationStore';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';

/**
 * Merge visible eliminated players: add newly eliminated slots (compared to old state) to current set.
 * Returns a new Set so Svelte $state reactivity tracks the update.
 */
export function mergeVisibleEliminatedPlayers(
    currentVisible: Set<number>,
    oldState: GalactopolyGameStateData | null,
    newState: GalactopolyGameStateData
): Set<number> {
    if (!oldState) return new Set(currentVisible);
    const oldObj = GalactopolyGameState.fromJSON(oldState);
    const newObj = GalactopolyGameState.fromJSON(newState);
    const oldEliminated = new Set(oldObj.state.eliminatedPlayers || []);
    const newEliminated = new Set(newObj.state.eliminatedPlayers || []);
    const result = new Set(currentVisible);
    for (const slot of newEliminated) {
        if (!oldEliminated.has(slot)) result.add(slot);
    }
    return result;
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

