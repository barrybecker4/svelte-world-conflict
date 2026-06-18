import type { CSCState } from '$lib/game/types';
import { legalMovesForPlayer } from '$lib/game/logic/moves';
import { allLegalDropMoves } from '$lib/game/logic/drops';
import { applyMove, applyDrop } from '$lib/game/logic/gameState';
import { evaluate, PIECE_VALUES } from './evaluation';
import type { NormalMove, GameMove } from '$lib/game/logic/moves';
import type { DropMove } from '$lib/game/logic/drops';
import type { CastleMove } from '$lib/game/logic/castling';

type AnyMove = GameMove | DropMove;

const MAX_SCORE = 200000;

/** Order moves for better alpha-beta cutoffs: captures first, drops second, quiet moves last */
function orderMoves(state: CSCState, moves: AnyMove[]): AnyMove[] {
    return moves.sort((a, b) => {
        const scoreA = movePriority(state, a);
        const scoreB = movePriority(state, b);
        return scoreB - scoreA;
    });
}

function movePriority(state: CSCState, move: AnyMove): number {
    if (move.type === 'castle') return 5;
    if (move.type === 'drop') {
        return PIECE_VALUES[move.pieceType] * 0.1;
    }
    const captured = state.board[move.to[0]][move.to[1]];
    if (captured) {
        const attacker = state.board[move.from[0]][move.from[1]];
        return PIECE_VALUES[captured.type] - (attacker ? PIECE_VALUES[attacker.type] * 0.1 : 0);
    }
    return 0;
}

function applyAnyMove(state: CSCState, move: AnyMove): CSCState {
    if (move.type === 'drop') return applyDrop(state, move);
    return applyMove(state, move as NormalMove | CastleMove);
}

/** Alpha-beta minimax search */
function alphabeta(
    state: CSCState,
    depth: number,
    alpha: number,
    beta: number,
    maximizing: boolean,
    deadline: number
): number {
    if (state.phase === 'completed') return evaluate(state);
    if (depth === 0) return evaluate(state);
    if (Date.now() > deadline) return evaluate(state);

    const allMoves: AnyMove[] = [
        ...legalMovesForPlayer(state),
        ...allLegalDropMoves(state)
    ];

    if (allMoves.length === 0) return evaluate(state);

    const ordered = orderMoves(state, allMoves);

    if (maximizing) {
        let maxEval = -MAX_SCORE;
        for (const move of ordered) {
            if (Date.now() > deadline) break;
            const child = applyAnyMove(state, move);
            // If child is still in pawn_replace, skip for simplicity
            if (child.phase === 'pawn_replace') {
                maxEval = Math.max(maxEval, evaluate(child));
                continue;
            }
            const val = alphabeta(child, depth - 1, alpha, beta, false, deadline);
            maxEval = Math.max(maxEval, val);
            alpha = Math.max(alpha, val);
            if (beta <= alpha) break;
        }
        return maxEval;
    } else {
        let minEval = MAX_SCORE;
        for (const move of ordered) {
            if (Date.now() > deadline) break;
            const child = applyAnyMove(state, move);
            if (child.phase === 'pawn_replace') {
                minEval = Math.min(minEval, evaluate(child));
                continue;
            }
            const val = alphabeta(child, depth - 1, alpha, beta, true, deadline);
            minEval = Math.min(minEval, val);
            beta = Math.min(beta, val);
            if (beta <= alpha) break;
        }
        return minEval;
    }
}

export interface SearchResult {
    move: AnyMove;
    score: number;
}

/**
 * Iterative deepening alpha-beta search with a time limit.
 * Returns the best move found within the time budget.
 */
export function iterativeDeepeningSearch(
    state: CSCState,
    timeLimitMs: number
): SearchResult | null {
    const deadline = Date.now() + timeLimitMs;
    const maximizing = state.currentPlayer === 0;

    const allMoves: AnyMove[] = [
        ...legalMovesForPlayer(state),
        ...allLegalDropMoves(state)
    ];
    if (allMoves.length === 0) return null;

    let bestMove = allMoves[0];
    let bestScore = maximizing ? -MAX_SCORE : MAX_SCORE;

    for (let depth = 1; depth <= 6; depth++) {
        if (Date.now() > deadline) break;

        let iterBestMove = allMoves[0];
        let iterBestScore = maximizing ? -MAX_SCORE : MAX_SCORE;

        const ordered = orderMoves(state, [...allMoves]);

        for (const move of ordered) {
            if (Date.now() > deadline) break;
            const child = applyAnyMove(state, move);
            const score = alphabeta(child, depth - 1, -MAX_SCORE, MAX_SCORE, !maximizing, deadline);
            if (maximizing ? score > iterBestScore : score < iterBestScore) {
                iterBestScore = score;
                iterBestMove = move;
            }
        }

        bestMove = iterBestMove;
        bestScore = iterBestScore;

        // Early exit if winning move found
        if (Math.abs(bestScore) > 50000) break;
    }

    return { move: bestMove, score: bestScore };
}
