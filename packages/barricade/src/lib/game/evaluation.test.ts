import { describe, expect, it } from 'vitest';
import { createInitialState } from './state';
import { evaluate, pathStats, raceShift } from './evaluation';
import { UNREACHABLE, WIN_SCORE } from './layout';

describe('pathStats', () => {
    it('uses UNREACHABLE for missing second rank on a single length', () => {
        expect(pathStats([3])).toEqual({ shortest: 3, second: UNREACHABLE, furthest: 3 });
    });

    it('sorts before picking shortest, second, and furthest', () => {
        expect(pathStats([5, 1, 3])).toEqual({ shortest: 1, second: 3, furthest: 5 });
    });
});

describe('evaluate', () => {
    it('returns large positive or negative scores for winners', () => {
        const win0 = createInitialState();
        win0.winner = 0;
        const win1 = createInitialState();
        win1.winner = 1;
        expect(evaluate(win0)).toBe(WIN_SCORE);
        expect(evaluate(win1)).toBe(-WIN_SCORE);
    });

    it('matches the weighted path gap formula', () => {
        const p1 = { shortest: 2, second: 4, furthest: 6 };
        const p2 = { shortest: 5, second: 7, furthest: 9 };
        expect(raceShift(p1, p2)).toBe(26 * 3 + 20 * 3 + 8 * 3);
    });
});
