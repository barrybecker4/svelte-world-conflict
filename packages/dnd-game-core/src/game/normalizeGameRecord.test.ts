import { describe, expect, it } from 'vitest';
import type { GameRecord } from '../types';
import { normalizeGameRecord } from './normalizeGameRecord';

function minimalGame(): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        }
    };
}

describe('normalizeGameRecord', () => {
    it('returns the same object when no legacy fields are present', () => {
        const game = minimalGame();
        expect(normalizeGameRecord(game)).toBe(game);
        expect('activity' in game).toBe(false);
    });

    it('removes legacy activity field', () => {
        const game = minimalGame() as GameRecord & { activity?: unknown };
        game.activity = { lastSeen: Date.now() };
        const out = normalizeGameRecord(game);
        expect(out).toBe(game);
        expect('activity' in out).toBe(false);
    });
});
