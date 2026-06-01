import { describe, it, expect } from 'vitest';
import { isDndGameRecord } from './guards';
import type { GameRecord } from './types';

describe('isDndGameRecord', () => {
    it('returns true for a valid dnd game record', () => {
        const record: GameRecord = {
            gameId: 'dnd-test',
            status: 'PENDING',
            hostSlotIndex: 0,
            maxPlayers: 2,
            players: [],
            dnd: {
                scenarioId: 'sunless-citadel',
                sheets: {},
                log: { compressedSummary: '', recentEvents: [] },
                chatTail: []
            },
            createdAt: Date.now()
        };
        expect(isDndGameRecord(record)).toBe(true);
    });

    it('returns false when gameId does not start with dnd-', () => {
        expect(
            isDndGameRecord({
                gameId: 'other-test',
                dnd: { scenarioId: 'x', sheets: {}, log: {}, chatTail: [] }
            })
        ).toBe(false);
    });

    it('returns false when dnd state is missing', () => {
        expect(isDndGameRecord({ gameId: 'dnd-test' })).toBe(false);
    });

    it('returns false for null and non-objects', () => {
        expect(isDndGameRecord(null)).toBe(false);
        expect(isDndGameRecord('dnd-test')).toBe(false);
    });
});
