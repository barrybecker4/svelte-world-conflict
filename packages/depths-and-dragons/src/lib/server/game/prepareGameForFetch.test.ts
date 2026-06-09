import { describe, expect, it, vi } from 'vitest';
import {
    gamePayloadForFetch,
    parseForSlotParam,
    persistPreparedGameForFetch,
    prepareGameForFetch
} from './prepareGameForFetch';
import { VersionConflictError } from '../storage/GameStorage';
import type { GameStorage } from '../storage/GameStorage';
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

describe('persistPreparedGameForFetch', () => {
    it('skips save when not dirty', async () => {
        const game = baseGame();
        const prepared = prepareGameForFetch(game);
        const saveGame = vi.fn();
        const storage = { saveGame, getGame: vi.fn() } as unknown as GameStorage;
        const result = await persistPreparedGameForFetch(storage, 'dnd-test', prepared);
        expect(result).toBe(game);
        expect(saveGame).not.toHaveBeenCalled();
    });

    it('re-prepares fresh game on version conflict', async () => {
        const game = baseGame();
        game.connectedSlots = { '0': true };
        game.connectedAt = { '0': Date.now() - 4 * 60_000 };
        const prepared = prepareGameForFetch(game);
        expect(prepared.dirty).toBe(true);

        const fresh = { ...game, lastUpdateAt: 5000 };
        const saveGame = vi
            .fn()
            .mockRejectedValue(new VersionConflictError('dnd-test', 'conflict'));
        const getGame = vi.fn().mockResolvedValue(fresh);
        const storage = { saveGame, getGame } as unknown as GameStorage;

        const result = await persistPreparedGameForFetch(storage, 'dnd-test', prepared);
        expect(getGame).toHaveBeenCalledWith('dnd-test');
        expect(result.lastUpdateAt).toBe(fresh.lastUpdateAt);
    });
});
