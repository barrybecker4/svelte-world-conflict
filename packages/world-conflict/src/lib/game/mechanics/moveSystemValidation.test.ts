import { describe, it, expect } from 'vitest';
import {
    canSelectSourceRegion,
    getMaxMovableSoldiers,
    getValidTargetRegions
} from './moveSystemValidation';
import type { GameStateData } from '$lib/game/entities/gameTypes';

function createGameState(overrides: Partial<GameStateData> = {}): GameStateData {
    return {
        id: 1,
        gameId: 'test',
        turnNumber: 1,
        currentPlayerSlot: 0,
        players: [{ slotIndex: 0, name: 'Human', color: '#f00', isAI: false }],
        regions: [
            { index: 0, name: 'A', neighbors: [1], x: 0, y: 0, hasTemple: false, points: [] },
            { index: 1, name: 'B', neighbors: [0], x: 10, y: 0, hasTemple: false, points: [] }
        ],
        movesRemaining: 3,
        maxTurns: 100,
        ownersByRegion: { 0: 0, 1: 1 },
        soldiersByRegion: {
            0: [{ i: 1 }],
            1: [{ i: 2 }]
        },
        templesByRegion: {},
        faithByPlayer: { 0: 0, 1: 0 },
        conqueredRegions: [],
        eliminatedPlayers: [],
        rngSeed: 'seed',
        ...overrides
    };
}

describe('moveSystemValidation', () => {
    describe('getMaxMovableSoldiers', () => {
        it('returns zero when only one soldier is present', () => {
            expect(getMaxMovableSoldiers(1)).toBe(0);
        });

        it('requires one soldier to remain in the source region', () => {
            expect(getMaxMovableSoldiers(3)).toBe(2);
        });
    });

    describe('canSelectSourceRegion', () => {
        it('rejects regions with only one soldier', () => {
            const gameState = createGameState();
            expect(canSelectSourceRegion(gameState, 0)).toBe(false);
        });

        it('allows regions with at least two soldiers', () => {
            const gameState = createGameState({
                soldiersByRegion: {
                    0: [{ i: 1 }, { i: 2 }],
                    1: [{ i: 3 }]
                }
            });
            expect(canSelectSourceRegion(gameState, 0)).toBe(true);
        });
    });

    describe('getValidTargetRegions', () => {
        it('returns no targets when the source cannot spare a soldier', () => {
            const gameState = createGameState();
            expect(getValidTargetRegions(gameState, 0)).toEqual([]);
        });
    });
});
