import { iterativeDeepeningAlphaBeta } from 'game-search';
import type { CSCState } from '#lib/game/types.js';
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

    const result = iterativeDeepeningAlphaBeta({
        state,
        hooks,
        maximizing,
        scoreMin: -MAX_SCORE,
        scoreMax: MAX_SCORE,
        deadline,
        maxDepth: 6,
        listRootMoves: s => orderMoves(s, [...allMoves(s)]),
        applyRootMove: applyAnyMove,
        shouldStopDeepening: (_depth, bestScore) => Math.abs(bestScore) > 50000
    });

    if (!result.move) return null;
    return { move: result.move, score: result.score };
}
