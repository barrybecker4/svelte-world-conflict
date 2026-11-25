import type { AiDifficulty, ColorIndex, GuesserBoard, ScoringMode } from '../types';
import { codesEqual, feedbackMatches, scoreCounts } from '../scoring';
import { enumerateCodes, pickRandom } from './enumerate';

function unusedCodes(all: ColorIndex[][], board: GuesserBoard): ColorIndex[][] {
    return all.filter(code => {
        for (const g of board.guesses) {
            if (codesEqual(g.pegs, code)) return false;
        }
        if (board.pending && codesEqual(board.pending.pegs, code)) return false;
        return true;
    });
}

function consistentWithGuess(
    code: ColorIndex[],
    guess: ColorIndex[],
    expectedBlack: number,
    expectedWhite: number,
    pegMarks: GuesserBoard['guesses'][0]['pegMarks'] | null,
    mode: ScoringMode
): boolean {
    return feedbackMatches(
        code,
        guess,
        { black: expectedBlack, white: expectedWhite },
        pegMarks,
        mode
    );
}

function filterConsistentAll(
    candidates: ColorIndex[][],
    board: GuesserBoard,
    mode: ScoringMode
): ColorIndex[][] {
    return candidates.filter(code => {
        for (const g of board.guesses) {
            if (!consistentWithGuess(code, g.pegs, g.counts.black, g.counts.white, g.pegMarks, mode)) {
                return false;
            }
        }
        return true;
    });
}

function filterConsistentLast(
    candidates: ColorIndex[][],
    board: GuesserBoard,
    mode: ScoringMode
): ColorIndex[][] {
    if (board.guesses.length === 0) return candidates;
    const g = board.guesses[board.guesses.length - 1];
    return candidates.filter(code =>
        consistentWithGuess(code, g.pegs, g.counts.black, g.counts.white, g.pegMarks, mode)
    );
}

/** Hard: minimize worst-case remaining size; guess from remaining set only. */
function pickHard(remaining: ColorIndex[][], rng = Math.random): ColorIndex[] {
    if (remaining.length <= 2) return pickRandom(remaining, rng);

    let best: ColorIndex[] = remaining[0];
    let bestWorst = Infinity;
    // Cap evaluation for large spaces
    const guessPool = remaining.length > 200 ? remaining.slice(0, 200) : remaining;
    const secretPool = remaining.length > 400 ? remaining.slice(0, 400) : remaining;

    for (const guess of guessPool) {
        const buckets = new Map<string, number>();
        for (const secret of secretPool) {
            const c = scoreCounts(secret, guess);
            const key = `${c.black},${c.white}`;
            buckets.set(key, (buckets.get(key) ?? 0) + 1);
        }
        let worst = 0;
        for (const n of buckets.values()) worst = Math.max(worst, n);
        if (worst < bestWorst || (worst === bestWorst && rng() < 0.3)) {
            bestWorst = worst;
            best = guess;
        }
    }
    return best;
}

/** Chance an Easy AI ignores feedback and plays any unused code, so it misses obvious deductions. */
export const EASY_SLIP_CHANCE = 0.35;

export function pickAiGuess(
    board: GuesserBoard,
    positions: number,
    numColors: number,
    mode: ScoringMode,
    difficulty: AiDifficulty,
    rng = Math.random
): ColorIndex[] {
    const all = enumerateCodes(positions, numColors);
    const unused = unusedCodes(all, board);

    if (difficulty === 'easy') {
        if (rng() >= 1 - EASY_SLIP_CHANCE && unused.length > 0) return pickRandom(unused, rng);
        const pool = filterConsistentLast(unused, board, mode);
        const use = pool.length > 0 ? pool : unused;
        return pickRandom(use, rng);
    }

    const remaining = filterConsistentAll(unused, board, mode);
    if (remaining.length === 0) {
        // Shouldn't happen if scoring is consistent; fall back
        return pickRandom(unused.length > 0 ? unused : all, rng);
    }

    if (difficulty === 'medium') {
        return pickRandom(remaining, rng);
    }

    return pickHard(remaining, rng);
}
