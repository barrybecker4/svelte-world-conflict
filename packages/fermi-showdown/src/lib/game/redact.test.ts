import { describe, expect, it } from 'vitest';
import type { GameRecord } from './types';
import { redactGameForApi } from './redact';
import { getQuestionById } from './questionBank';

describe('redactGameForApi', () => {
    it('masks other submissions during ANSWERING', () => {
        const q = getQuestionById('speed-light-ms')!;
        const game: GameRecord = {
            gameId: 'x',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 2,
            players: [
                { slotIndex: 0, name: 'A', color: '#a' },
                { slotIndex: 1, name: 'B', color: '#b' }
            ],
            fermi: {
                difficulty: 'easy',
                totalRounds: 1,
                roundIndex: 0,
                phase: 'ANSWERING',
                phaseStartedAt: 1,
                phaseEndsAt: 9999999999999,
                currentQuestion: { ...q },
                submissions: {
                    '0': { guess: 1e8, low: 1e7, high: 1e9, submittedAt: 1 },
                    '1': { guess: 2e8, low: 2e7, high: 2e9, submittedAt: 2 }
                },
                scores: {},
                lastRoundBreakdown: null,
                questionDeckIds: []
            },
            createdAt: 1,
            lastUpdateAt: 1
        };

        const for0 = redactGameForApi(game, 0);
        const s0 = for0.fermi.submissions['0'];
        const s1 = for0.fermi.submissions['1'];
        expect(s0 && 'guess' in s0).toBe(true);
        expect(s1 && 'guess' in s1).toBe(false);
        expect(s1 && 'submitted' in s1 && s1.submitted).toBe(true);
        expect('truth' in (for0.fermi.currentQuestion ?? {})).toBe(false);
        expect('answerExplanation' in (for0.fermi.currentQuestion ?? {})).toBe(false);
    });
});
