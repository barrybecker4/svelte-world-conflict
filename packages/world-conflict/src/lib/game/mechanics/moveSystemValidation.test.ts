import { describe, it, expect } from 'vitest';
import { Region } from '#lib/game/entities/Region.js';
import type { GameStateData, Player } from '#lib/game/entities/gameTypes.js';
import { canSelectTargetRegion, getValidTargetRegions } from './moveSystemValidation';
import { SELECT_TARGET } from './moveConstants';
import type { MoveState } from './moveTypes';

function createRegion(index: number, neighbors: number[]): Region {
    return new Region({
        index,
        name: `Region ${index}`,
        neighbors,
        x: 100 + index * 50,
        y: 100,
        hasTemple: false,
        points: []
    });
}

function createPlayer(slotIndex: number): Player {
    return {
        slotIndex,
        name: `Player ${slotIndex}`,
        color: '#9d9',
        isAI: false
    };
}

function createGameState(options?: {
    regions?: Region[];
    ownersByRegion?: Record<number, number>;
    soldiersByRegion?: Record<number, { i: number }[]>;
    conqueredRegions?: number[];
}): GameStateData {
    const regions = options?.regions ?? [
        createRegion(0, [1]),
        createRegion(1, [0, 2]),
        createRegion(2, [1]),
        createRegion(3, []) // far / non-adjacent to 0
    ];
    return {
        id: 1,
        gameId: 'test-game',
        turnNumber: 1,
        currentPlayerSlot: 0,
        players: [createPlayer(0), createPlayer(1)],
        regions,
        movesRemaining: 3,
        maxTurns: 10,
        ownersByRegion: options?.ownersByRegion ?? { 0: 0, 1: 1, 2: 1, 3: 1 },
        soldiersByRegion: options?.soldiersByRegion ?? {
            0: [{ i: 1 }, { i: 2 }],
            1: [{ i: 3 }],
            2: [{ i: 4 }],
            3: [{ i: 5 }]
        },
        templesByRegion: {},
        faithByPlayer: { 0: 0, 1: 0 },
        conqueredRegions: options?.conqueredRegions ?? [],
        eliminatedPlayers: [],
        rngSeed: 'test'
    };
}

function createMoveState(sourceRegion: number): MoveState {
    return {
        mode: SELECT_TARGET,
        sourceRegion,
        targetRegion: null,
        buildRegion: null,
        selectedSoldierCount: 1,
        maxSoldiers: 2,
        availableMoves: 3,
        isMoving: false
    };
}

describe('getValidTargetRegions', () => {
    it('returns only the source region neighbors', () => {
        const gameState = createGameState();
        expect(getValidTargetRegions(gameState, 0)).toEqual([1]);
        expect(getValidTargetRegions(gameState, 1)).toEqual([0, 2]);
    });

    it('never returns every region index when source has few neighbors', () => {
        const gameState = createGameState();
        const targets = getValidTargetRegions(gameState, 0);
        const allIndices = gameState.regions.map(r => r.index);

        expect(targets.length).toBeLessThan(allIndices.length);
        expect(targets).not.toEqual(allIndices);
        expect(targets.includes(3)).toBe(false);
    });

    it('returns a defensive copy so callers cannot mutate map topology', () => {
        const gameState = createGameState();
        const targets = getValidTargetRegions(gameState, 0);
        targets.push(3);

        expect(getValidTargetRegions(gameState, 0)).toEqual([1]);
        expect(gameState.regions.find(r => r.index === 0)?.neighbors).toEqual([1]);
    });

    it('ignores non-array neighbors instead of string-includes false positives', () => {
        const gameState = createGameState();
        const region0 = gameState.regions.find(r => r.index === 0)!;
        (region0 as { neighbors: unknown }).neighbors = '1,2,3';

        expect(getValidTargetRegions(gameState, 0)).toEqual([]);
    });

    it('filters neighbor entries that are not real region indices', () => {
        const gameState = createGameState({
            regions: [createRegion(0, [1, 99, 2]), createRegion(1, [0]), createRegion(2, [0])]
        });

        expect(getValidTargetRegions(gameState, 0)).toEqual([1, 2]);
    });
});

describe('canSelectTargetRegion', () => {
    it('rejects a non-adjacent region and requests cancel so highlights clear', () => {
        const gameState = createGameState();
        const result = canSelectTargetRegion(gameState, createMoveState(0), 3);

        expect(result.valid).toBe(false);
        expect(result.shouldCancel).toBe(true);
    });

    it('accepts an adjacent region', () => {
        const gameState = createGameState();
        const result = canSelectTargetRegion(gameState, createMoveState(0), 1);

        expect(result).toEqual({ valid: true });
    });
});
