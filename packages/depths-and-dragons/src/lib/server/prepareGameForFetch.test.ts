import { describe, expect, it } from 'vitest';
import {
    gamePayloadForFetch,
    parseForSlotParam,
    prepareGameForFetch
} from './prepareGameForFetch';
import type { GameRecord } from '@dnd/game-core/types';

function baseGame(): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [
            { slotIndex: 0, name: 'Host', color: '#f00' },
            { slotIndex: 1, name: 'Guest', color: '#00f' }
        ],
        dnd: {
            scenarioId: 'test',
            sheets: { '0': { name: 'Host' } as never, '1': { name: 'Guest' } as never },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now(),
        lastUpdateAt: 1000
    };
}

describe('prepareGameForFetch', () => {
    it('returns dirty=false when no repairs needed', () => {
        const game = baseGame();
        const result = prepareGameForFetch(game);
        expect(result.dirty).toBe(false);
        expect(result.expectedVersion).toBeUndefined();
    });
});

describe('parseForSlotParam', () => {
    it('returns undefined for empty values', () => {
        expect(parseForSlotParam(null)).toBeUndefined();
        expect(parseForSlotParam('')).toBeUndefined();
    });

    it('parses valid slot numbers', () => {
        expect(parseForSlotParam('1')).toBe(1);
    });

    it('returns undefined for invalid numbers', () => {
        expect(parseForSlotParam('abc')).toBeUndefined();
    });
});

describe('gamePayloadForFetch', () => {
    it('returns full game when forSlot is undefined', () => {
        const game = baseGame();
        expect(gamePayloadForFetch(game, undefined)).toBe(game);
    });
});
