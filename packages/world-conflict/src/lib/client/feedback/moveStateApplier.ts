import type { GameStateData } from '$lib/game/entities/gameTypes';
import type { DetectedMove } from './MoveDetector.types';

/**
 * Clone game state for animation (deep copy).
 */
export function cloneState(state: GameStateData): GameStateData {
    return JSON.parse(JSON.stringify(state));
}

/**
 * Add one recruited soldier to the animation state (for playback).
 */
export function addRecruitedSoldierToState(
    state: GameStateData,
    regionIndex: number,
    getNextId: () => number
): void {
    if (!state.soldiersByRegion) state.soldiersByRegion = {};
    if (!state.soldiersByRegion[regionIndex]) state.soldiersByRegion[regionIndex] = [];
    state.soldiersByRegion[regionIndex] = [
        ...state.soldiersByRegion[regionIndex],
        { i: getNextId() }
    ];
}

/**
 * Transfer soldiers between regions in the animation state.
 */
export function transferSoldiers(
    state: GameStateData,
    sourceRegion: number,
    targetRegion: number,
    count: number
): void {
    const sourceSoldiers = [...(state.soldiersByRegion![sourceRegion] || [])];
    const targetSoldiers = [...(state.soldiersByRegion![targetRegion] || [])];

    const soldiersToMove = sourceSoldiers.splice(-count, count);
    soldiersToMove.forEach(s => {
        s.movingToRegion = undefined;
        s.attackedRegion = undefined;
    });
    targetSoldiers.push(...soldiersToMove);

    state.soldiersByRegion![sourceRegion] = sourceSoldiers;
    state.soldiersByRegion![targetRegion] = targetSoldiers;
}

/**
 * Apply a move to the animation state so subsequent animations start from correct positions.
 */
export function applyMoveToState(
    state: GameStateData,
    move: DetectedMove,
    getNextId: () => number
): GameStateData {
    const newState = cloneState(state);

    if (move.type === 'failed_attack') {
        return newState;
    }

    if (move.type === 'recruitment') {
        addRecruitedSoldierToState(newState, move.regionIndex, getNextId);
        return newState;
    }

    if (move.type === 'upgrade') {
        return newState;
    }

    if (move.type !== 'movement' && move.type !== 'conquest') {
        return newState;
    }

    const { sourceRegion, regionIndex: targetRegion, soldierCount = 0 } = move;

    if (sourceRegion !== undefined && newState.soldiersByRegion) {
        transferSoldiers(newState, sourceRegion, targetRegion, soldierCount);
    }

    if (move.type === 'conquest' && move.newOwner !== undefined) {
        newState.ownersByRegion = {
            ...newState.ownersByRegion,
            [targetRegion]: move.newOwner
        };
    }

    return newState;
}
