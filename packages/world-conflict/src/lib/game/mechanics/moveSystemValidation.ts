/**
 * Pure validation helpers for MoveSystem.
 * Used to check source/target region selection and move validity.
 */
import type { MoveState } from './moveTypes';
import type { GameStateData } from '$lib/game/entities/gameTypes';

/** At least one soldier must remain in the source region after a move. */
export function getMaxMovableSoldiers(soldierCount: number): number {
    return Math.max(0, soldierCount - 1);
}

export function canSelectSourceRegion(gameState: GameStateData, regionIndex: number): boolean {
    const currentPlayerSlot = gameState.currentPlayerSlot;
    const owner = gameState.ownersByRegion[regionIndex];
    if (owner !== currentPlayerSlot) return false;
    if (gameState.conqueredRegions?.includes(regionIndex)) return false;
    const soldiers = gameState.soldiersByRegion[regionIndex] || [];
    return getMaxMovableSoldiers(soldiers.length) > 0;
}

export function canSelectTargetRegion(
    gameState: GameStateData,
    state: MoveState,
    regionIndex: number
): { valid: boolean; shouldCancel?: boolean } {
    if (state.sourceRegion === null) {
        return { valid: false };
    }
    if (regionIndex === state.sourceRegion) {
        return { valid: false, shouldCancel: true };
    }
    const sourceRegion = gameState.regions.find(r => r.index === state.sourceRegion);
    if (!sourceRegion || !sourceRegion.neighbors.includes(regionIndex)) {
        return { valid: false };
    }
    const availableSoldiers = gameState.soldiersByRegion[state.sourceRegion]?.length || 0;
    if (getMaxMovableSoldiers(availableSoldiers) < 1) {
        return { valid: false, shouldCancel: true };
    }
    return { valid: true };
}

export function getValidTargetRegions(gameState: GameStateData, sourceRegionIndex: number): number[] {
    const sourceRegion = gameState.regions.find(r => r.index === sourceRegionIndex);
    if (!sourceRegion) return [];
    if (gameState.conqueredRegions?.includes(sourceRegionIndex)) return [];
    const availableSoldiers = gameState.soldiersByRegion[sourceRegionIndex]?.length || 0;
    if (getMaxMovableSoldiers(availableSoldiers) < 1) return [];
    return sourceRegion.neighbors || [];
}
