/**
 * Soldier ID Generator
 * Simple incrementing counter - guaranteed unique, no collisions possible
 */

let nextSoldierId = 1;

/**
 * Generate a unique soldier ID
 * Uses a simple incrementing counter for guaranteed uniqueness
 *
 * @returns Unique soldier ID
 */
export function generateSoldierId(): number {
    return nextSoldierId++;
}

/**
 * Next soldier ID for an existing game state: one greater than the largest ID present.
 * Deterministic (depends only on state), so the server and all clients that reduce the
 * same action generate the same IDs. Use this for any soldier created after game setup.
 */
export function nextSoldierIdForState(state: { soldiersByRegion?: Record<number, { i: number }[]> }): number {
    let maxId = 0;
    const byRegion = state.soldiersByRegion ?? {};
    for (const key of Object.keys(byRegion)) {
        const soldiers = byRegion[Number(key)];
        if (!soldiers) continue;
        for (const s of soldiers) {
            if (typeof s.i === 'number' && s.i > maxId) maxId = s.i;
        }
    }
    return maxId + 1;
}

/**
 * Reset the ID generator (mainly for testing)
 */
export function resetSoldierIdGenerator(): void {
    nextSoldierId = 1;
}
