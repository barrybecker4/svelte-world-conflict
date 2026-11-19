import { describe, it, expect } from 'vitest';
import { isStorageRecordNewerThan } from '../room/gameRoomFreshness';
import type { GameRecord } from '#lib/game/types.js';

function record(lastUpdateAt: number, hasState = true): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players: [],
        gameState: hasState ? ({ tickCount: 0 } as GameRecord['gameState']) : null,
        createdAt: 0,
        lastUpdateAt
    };
}

describe('isStorageRecordNewerThan', () => {
    it('returns false when fresh is null or missing gameState', () => {
        expect(isStorageRecordNewerThan(record(100), null)).toBe(false);
        expect(isStorageRecordNewerThan(record(100), record(200, false))).toBe(false);
    });

    it('returns true when fresh lastUpdateAt is greater', () => {
        expect(isStorageRecordNewerThan(record(100), record(150))).toBe(true);
    });

    it('returns false when fresh is older or equal', () => {
        expect(isStorageRecordNewerThan(record(100), record(50))).toBe(false);
        expect(isStorageRecordNewerThan(record(100), record(100))).toBe(false);
    });
});
