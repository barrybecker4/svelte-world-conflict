import { describe, expect, it } from 'vitest';
import { checkConsistency } from './consistencyCheck.js';
import type { ScoredGuess } from './types.js';

function scored(pegs: number[], black: number, white: number): ScoredGuess {
    return {
        pegs,
        counts: { black, white },
        pegMarks: pegs.map(() => 'none'),
        scoredAt: 0
    };
}

describe('checkConsistency', () => {
    it('returns empty for no scored guesses', () => {
        expect(checkConsistency([0, 1, 2, 3], [])).toEqual([]);
    });

    it('marks all rows ok when candidate matches every prior score', () => {
        const candidate = [0, 1, 2, 3];
        const guesses = [
            scored([0, 1, 2, 4], 3, 0),
            scored([3, 2, 1, 0], 0, 4)
        ];
        expect(checkConsistency(candidate, guesses)).toEqual([{ ok: true }, { ok: true }]);
    });

    it('reports would-be counts for conflicting rows', () => {
        const candidate = [0, 1, 2, 3];
        // Prior guess scored as if secret were something else: recorded 1 black 0 white,
        // but vs candidate [0,1,2,3] the same guess [0,0,0,0] yields 1 black 0 white — pick a mismatch.
        // guess [4,4,4,4] vs candidate → 0,0; if recorded as 2,0 → conflict
        const guesses = [
            scored([0, 1, 2, 4], 3, 0), // matches candidate
            scored([4, 4, 4, 4], 2, 0) // would be 0,0
        ];
        expect(checkConsistency(candidate, guesses)).toEqual([
            { ok: true },
            { ok: false, wouldBe: { black: 0, white: 0 } }
        ]);
    });

    it('uses black/white counts only (ignores pegMarks)', () => {
        const candidate = [0, 1, 2, 3];
        const guess: ScoredGuess = {
            pegs: [0, 1, 2, 4],
            counts: { black: 3, white: 0 },
            pegMarks: ['white', 'white', 'white', 'white'], // deliberately wrong vs counts
            scoredAt: 0
        };
        expect(checkConsistency(candidate, [guess])).toEqual([{ ok: true }]);
    });
});
