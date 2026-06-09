import { describe, expect, it } from 'vitest';
import { isFermiGameRecord } from './guards';

describe('isFermiGameRecord', () => {
    it('accepts a minimal valid Fermi record', () => {
        const g = {
            gameId: 'fermi-abc',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 2,
            players: [],
            createdAt: 1,
            fermi: {
                difficulty: 'easy',
                totalRounds: 1,
                roundIndex: 0,
                phase: 'ANSWERING',
                phaseStartedAt: 1,
                phaseEndsAt: 2,
                currentQuestion: null,
                submissions: {},
                scores: {},
                lastRoundBreakdown: null,
                questionDeckIds: []
            }
        };
        expect(isFermiGameRecord(g)).toBe(true);
    });

    it('rejects records missing fermi payload', () => {
        const otherGameLike = {
            gameId: 'other-a07214e7',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 6,
            players: [],
            createdAt: 1
        };
        expect(isFermiGameRecord(otherGameLike)).toBe(false);
    });
});
