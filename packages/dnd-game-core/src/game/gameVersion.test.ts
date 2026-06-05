import { describe, it, expect } from 'vitest';
import { bumpLastUpdateAt, expectedVersionForSave } from './gameVersion';
import type { GameRecord } from '../types';

function minimalGame(lastUpdateAt?: number): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: 1,
        lastUpdateAt
    };
}

describe('gameVersion', () => {
    it('bumpLastUpdateAt returns the pre-bump timestamp for optimistic saves', () => {
        const game = minimalGame(1000);
        const expected = bumpLastUpdateAt(game);
        expect(expected).toBe(1000);
        expect(game.lastUpdateAt).toBeGreaterThan(1000);
    });

    it('expectedVersionForSave reads the current lastUpdateAt', () => {
        const game = minimalGame(42);
        expect(expectedVersionForSave(game)).toBe(42);
    });
});
