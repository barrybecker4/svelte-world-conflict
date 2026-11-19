import type { GameStateData, Soldier } from '#lib/game/entities/gameTypes.js';

/**
 * Utility functions for game state manipulation
 * Consolidates common patterns used across the codebase
 */

/**
 * Strip animation flags from a soldier (for display/store consistency).
 * Prevents persisted attackedRegion/movingToRegion from keeping hiddenSoldierIds stuck.
 */
function stripSoldierAnimationFlags(soldier: Soldier): Soldier {
    return {
        ...soldier,
        attackedRegion: undefined,
        movingToRegion: undefined
    };
}

/**
 * Clear battle-related transient state and strip soldier animation flags from game state.
 * Used whenever state is applied to the store so display and counts stay in sync.
 */
export function clearBattleState(gameState: GameStateData): GameStateData {
    const soldiersByRegion: GameStateData['soldiersByRegion'] = {};
    if (gameState.soldiersByRegion) {
        for (const key of Object.keys(gameState.soldiersByRegion)) {
            const regionIndex = Number(key);
            const soldiers = gameState.soldiersByRegion[regionIndex] || [];
            soldiersByRegion[regionIndex] = soldiers.map(stripSoldierAnimationFlags);
        }
    }
    return {
        ...gameState,
        soldiersByRegion,
        battlesInProgress: [],
        pendingMoves: []
    };
}

/**
 * Deep clone game state using JSON serialization
 * Useful for creating animation states without affecting the original
 */
export function cloneGameState(gameState: GameStateData): GameStateData {
    return JSON.parse(JSON.stringify(gameState));
}

/**
 * Get the number of regions owned by a player slot
 */
export function getRegionCount(gameState: GameStateData | null, slotIndex: number): number {
    if (!gameState?.ownersByRegion) return 0;
    return Object.values(gameState.ownersByRegion).filter(owner => owner === slotIndex).length;
}

/**
 * Check if an error message is an expected validation error
 * (as opposed to an unexpected system error)
 */
export function isExpectedValidationError(message: string): boolean {
    return (
        message.includes('conquered') ||
        message.includes('No moves remaining') ||
        message.includes('not owned by') ||
        message.includes('Invalid')
    );
}
