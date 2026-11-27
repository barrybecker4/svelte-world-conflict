import { scoreCounts } from './scoring.js';
import type { ColorIndex, ScoreCounts, ScoredGuess } from './types.js';

export type ConsistencyRowResult =
    | { ok: true }
    | { ok: false; wouldBe: ScoreCounts };

/**
 * If `candidate` were the Secret, which prior black/white scores would match?
 * Peg marks are ignored — counts only.
 */
export function checkConsistency(
    candidate: ColorIndex[],
    guesses: Pick<ScoredGuess, 'pegs' | 'counts'>[]
): ConsistencyRowResult[] {
    return guesses.map(g => {
        const wouldBe = scoreCounts(candidate, g.pegs);
        if (wouldBe.black === g.counts.black && wouldBe.white === g.counts.white) {
            return { ok: true };
        }
        return { ok: false, wouldBe };
    });
}

export function consistencyConflictCount(rows: ConsistencyRowResult[]): number {
    return rows.reduce((n, r) => n + (r.ok ? 0 : 1), 0);
}
