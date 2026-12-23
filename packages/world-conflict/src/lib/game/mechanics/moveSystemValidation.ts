/**
 * Pure validation helpers for MoveSystem.
 * Used to check source/target region selection and move validity.
 */
import type { MoveState } from './moveTypes';
import type { GameStateData } from '#lib/game/entities/gameTypes.js';

export function canSelectSourceRegion(gameState: GameStateData, regionIndex: number): boolean {
    const currentPlayerSlot = gameState.currentPlayerSlot;
    const owner = gameState.ownersByRegion[regionIndex];
    if (owner !== currentPlayerSlot) return false;
    if (gameState.conqueredRegions?.includes(regionIndex)) return false;
    const soldiers = gameState.soldiersByRegion[regionIndex] || [];
    return soldiers.length > 0;
}

function getNeighborIndices(region: { neighbors?: unknown } | undefined): number[] {
    if (!region || !Array.isArray(region.neighbors)) return [];
    return region.neighbors.filter((n): n is number => typeof n === 'number');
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
    const neighbors = getNeighborIndices(sourceRegion);
    if (!neighbors.includes(regionIndex)) {
        // Non-adjacent click must clear selection so the UI cannot keep/expand target outlines.
        return { valid: false, shouldCancel: true };
    }
    const availableSoldiers = gameState.soldiersByRegion[state.sourceRegion]?.length || 0;
    if (availableSoldiers < 1) {
        return { valid: false, shouldCancel: true };
    }
    return { valid: true };
}

export function getValidTargetRegions(gameState: GameStateData, sourceRegionIndex: number): number[] {
    const sourceRegion = gameState.regions.find(r => r.index === sourceRegionIndex);
    if (!sourceRegion) return [];
    if (gameState.conqueredRegions?.includes(sourceRegionIndex)) return [];
    const availableSoldiers = gameState.soldiersByRegion[sourceRegionIndex]?.length || 0;
    if (availableSoldiers < 1) return [];

    const knownIndices = new Set(gameState.regions.map(r => r.index));
    // Copy + filter so UI code cannot mutate map topology, and so string/object
    // "neighbors" never pass String.includes false-positives to the highlighter.
    return getNeighborIndices(sourceRegion).filter(index => knownIndices.has(index));
}
