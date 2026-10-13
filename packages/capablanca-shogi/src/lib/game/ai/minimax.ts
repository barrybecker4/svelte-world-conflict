import { minimaxAlphaBeta } from 'game-search';
import type { CSCState } from '$lib/game/types';
import {
    allMoves,
    applyAnyMove,
    createCapablancaMinimaxHooks,
    orderMoves,
    type AnyMove
} from './searchHooks';

const MAX_SCORE = 200000;

export interface SearchResult {
    move: AnyMove;
    score: number;
}

/**
 * Iterative deepening alpha-beta search with a time limit.
 * Returns the best move found within the time budget.
 */
export function iterativeDeepeningSearch(state: CSCState, timeLimitMs: number): SearchResult | null {
    const deadline = Date.now() + timeLimitMs;
    const maximizing = state.currentPlayer === 0;
    const hooks = createCapablancaMinimaxHooks(deadline);

    const rootMoves = allMoves(state);
    if (rootMoves.length === 0) return null;

    let bestMove = rootMoves[0];
    let bestScore = maximizing ? -MAX_SCORE : MAX_SCORE;

    for (let depth = 1; depth <= 6; depth++) {
        if (Date.now() > deadline) break;

        let iterBestMove = rootMoves[0];
        let iterBestScore = maximizing ? -MAX_SCORE : MAX_SCORE;
        let completed = true;

        const ordered = orderMoves(state, [...rootMoves]);

        for (const move of ordered) {
            if (Date.now() > deadline) {
                completed = false;
                break;
            }
            const child = applyAnyMove(state, move);
            const { score, timedOut } = minimaxAlphaBeta(
                child,
                depth - 1,
                -MAX_SCORE,
                MAX_SCORE,
                hooks
            );
            if (timedOut) {
                completed = false;
                break;
            }
            if (maximizing ? score > iterBestScore : score < iterBestScore) {
                iterBestScore = score;
                iterBestMove = move;
            }
        }

        if (!completed && depth > 1) break;

        bestMove = iterBestMove;
        bestScore = iterBestScore;

        // Early exit if winning move found
        if (Math.abs(bestScore) > 50000) break;
    }

    return { move: bestMove, score: bestScore };
}
