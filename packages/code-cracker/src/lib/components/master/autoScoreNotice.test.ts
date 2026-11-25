import { describe, expect, it } from 'vitest';
import type { GuesserBoard } from '#lib/game/types.js';
import { autoScoreCountdownText, detectAutoScored } from './autoScoreNotice';

function board(slotIndex: number, deadline: number | null): GuesserBoard {
    return {
        slotIndex,
        guesses: [],
        pending: deadline === null ? null : { pegs: [0, 1, 2, 3], submittedAt: 0, scoreDeadlineAt: deadline },
        status: deadline === null ? 'active' : 'waiting_score'
    };
}

describe('detectAutoScored', () => {
    it('remembers pending deadlines', () => {
        const { autoScored, next } = detectAutoScored(new Map(), [board(1, 10_000), board(2, null)], 0);
        expect(autoScored).toEqual([]);
        expect([...next]).toEqual([[1, 10_000]]);
    });

    it('flags a guess that cleared once its deadline passed', () => {
        const { autoScored, next } = detectAutoScored(new Map([[1, 10_000]]), [board(1, null)], 10_200);
        expect(autoScored).toEqual([1]);
        expect(next.size).toBe(0);
    });

    it('does not flag a guess the Master scored early', () => {
        expect(detectAutoScored(new Map([[1, 10_000]]), [board(1, null)], 4_000).autoScored).toEqual([]);
    });
});

describe('autoScoreCountdownText', () => {
    it('labels the countdown as an auto-score timer', () => {
        expect(autoScoreCountdownText(9)).toBe('auto-scores in 9s');
        expect(autoScoreCountdownText(0)).toBe('auto-scoring…');
    });
});
