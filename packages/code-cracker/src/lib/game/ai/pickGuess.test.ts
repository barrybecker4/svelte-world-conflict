import { describe, expect, it } from 'vitest';
import { createEmptyBoard } from '../logic';
import { pickAiGuess } from './pickGuess';
import { scoreCounts } from '../scoring';
import type { GuesserBoard } from '../types';

describe('pickAiGuess', () => {
    it('easy avoids repeats and respects last feedback', () => {
        const board: GuesserBoard = {
            ...createEmptyBoard(1),
            guesses: [
                {
                    pegs: [0, 0, 0],
                    counts: { black: 1, white: 0 },
                    pegMarks: ['black', 'none', 'none'],
                    scoredAt: 1
                }
            ]
        };
        const guess = pickAiGuess(board, 3, 3, 'traditional', 'easy', () => 0);
        expect(guess).not.toEqual([0, 0, 0]);
        expect(guess).toHaveLength(3);
        // `guess` is treated as a candidate secret vs the last played row
        expect(scoreCounts(guess, [0, 0, 0])).toEqual({ black: 1, white: 0 });
    });

    it('medium stays in full consistent set', () => {
        const board: GuesserBoard = {
            ...createEmptyBoard(1),
            guesses: [
                {
                    pegs: [0, 1, 2],
                    counts: { black: 2, white: 0 },
                    pegMarks: ['black', 'black', 'none'],
                    scoredAt: 1
                }
            ]
        };
        const guess = pickAiGuess(board, 3, 3, 'traditional', 'medium', () => 0);
        expect(guess).not.toEqual([0, 1, 2]);
        expect(scoreCounts(guess, [0, 1, 2])).toEqual({ black: 2, white: 0 });
    });

    it('easy sometimes ignores feedback and plays any unused code', () => {
        const board: GuesserBoard = {
            ...createEmptyBoard(1),
            guesses: [
                {
                    pegs: [0, 0, 0],
                    counts: { black: 3, white: 0 },
                    pegMarks: ['black', 'black', 'black'],
                    scoredAt: 1
                }
            ]
        };
        // First rng draw (0.99) triggers the slip; second (0) picks the first unused code.
        const draws = [0.99, 0];
        const guess = pickAiGuess(board, 3, 3, 'traditional', 'easy', () => draws.shift() ?? 0);
        expect(guess).toEqual([0, 0, 1]);
    });
});
