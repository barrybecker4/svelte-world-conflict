import { describe, expect, it } from 'vitest';
import {
    guessesRemaining,
    numberedGuessRows,
    resolvePositions,
    usedGuessSlots
} from './guessStackModel.js';
import { rowChromeRem } from './columnLayout.js';
import type { GuesserBoard, ScoredGuess } from '#lib/game/types.js';

function board(partial: Partial<GuesserBoard> & { slotIndex?: number }): GuesserBoard {
    return {
        slotIndex: partial.slotIndex ?? 1,
        guesses: partial.guesses ?? [],
        pending: partial.pending ?? null,
        status: partial.status ?? 'active'
    };
}

describe('guessStackModel', () => {
    it('resolves positions from prop, pending, then history', () => {
        expect(resolvePositions(5, board({}))).toBe(5);
        expect(
            resolvePositions(
                undefined,
                board({ pending: { pegs: [0, 1, 2], submittedAt: 1, scoreDeadlineAt: 2 } })
            )
        ).toBe(3);
        const guess: ScoredGuess = {
            pegs: [0, 1, 2, 3],
            counts: { black: 0, white: 0 },
            pegMarks: ['none', 'none', 'none', 'none'],
            scoredAt: 1
        };
        expect(resolvePositions(undefined, board({ guesses: [guess] }))).toBe(4);
        expect(resolvePositions(undefined, board({}))).toBe(4);
    });

    it('counts used and remaining guess slots', () => {
        const b = board({
            guesses: [
                {
                    pegs: [0, 1],
                    counts: { black: 0, white: 0 },
                    pegMarks: ['none', 'none'],
                    scoredAt: 1
                }
            ],
            pending: { pegs: [2, 3], submittedAt: 2, scoreDeadlineAt: 3 }
        });
        expect(usedGuessSlots(b)).toBe(2);
        expect(guessesRemaining(5, 2)).toBe(3);
        expect(guessesRemaining(2, 5)).toBe(0);
    });

    it('numbers scored rows newest-first', () => {
        const guesses: ScoredGuess[] = [
            { pegs: [0], counts: { black: 0, white: 0 }, pegMarks: ['none'], scoredAt: 1 },
            { pegs: [1], counts: { black: 0, white: 0 }, pegMarks: ['none'], scoredAt: 2 }
        ];
        expect(numberedGuessRows(guesses).map(r => r.num)).toEqual([2, 1]);
    });
});

describe('rowChromeRem', () => {
    it('grows with more positions', () => {
        expect(rowChromeRem(5)).toBeGreaterThan(rowChromeRem(3));
    });
});
