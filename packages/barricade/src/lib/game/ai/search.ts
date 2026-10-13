import { minimaxAlphaBeta } from 'game-search';
import { evaluate } from '../evaluation';
import { applyFullMove } from '../moves';
import type { BarricadeState, FullMove } from '../types';
import { fallbackMove, generateCandidates } from './candidates';
import { createBarricadeMinimaxHooks } from './searchHooks';

export interface SearchResult {
    move: FullMove;
    score: number;
}

export type SearchProgress = {
    phase: 'preparing' | 'searching';
    steps: number;
    rootIndex: number;
    rootCount: number;
};

/**
 * Sync search used by the server and the browser worker.
 * `onProgress` is optional and reports coarse progress without yielding.
 */
export function chooseBestMove(
    state: BarricadeState,
    depth: number,
    onProgress?: (progress: SearchProgress) => void
): SearchResult {
    let phase: 'preparing' | 'searching' = 'preparing';
    let steps = 0;
    let rootIndex = 0;
    let rootCount = 1;
    const report = () => onProgress?.({ phase, steps, rootIndex, rootCount });

    const hooks = createBarricadeMinimaxHooks(() => {
        steps += 1;
        if ((steps & 31) === 0) report();
    });
    report();

    const moves = generateCandidates(state);
    if (moves.length === 0) {
        const fallback = fallbackMove(state);
        if (!fallback) throw new Error('No legal move');
        return { move: fallback, score: evaluate(state) };
    }

    phase = 'searching';
    rootCount = moves.length;
    steps = 0;
    report();

    const maximizing = state.currentPlayer === 0;
    let best = moves[0];
    let bestScore = maximizing ? -Infinity : Infinity;
    let alpha = -Infinity;
    let beta = Infinity;

    for (let i = 0; i < moves.length; i++) {
        rootIndex = i;
        steps = 0;
        report();
        const move = moves[i];
        const child = applyFullMove(state, move);
        const { score } = minimaxAlphaBeta(child, depth - 1, alpha, beta, hooks);
        if (maximizing) {
            if (score > bestScore) {
                bestScore = score;
                best = move;
            }
            if (score > alpha) alpha = score;
        } else if (score < bestScore) {
            bestScore = score;
            best = move;
            if (score < beta) beta = score;
        } else if (score < beta) {
            beta = score;
        }
        rootIndex = i + 1;
        steps = 0;
        report();
    }

    return { move: best, score: bestScore };
}
