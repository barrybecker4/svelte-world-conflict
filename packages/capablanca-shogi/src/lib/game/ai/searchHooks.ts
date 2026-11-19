import type { MinimaxHooks } from 'game-search';
import type { CSCState } from '#lib/game/types.js';
import { legalMovesForPlayer } from '#lib/game/logic/moves.js';
import { allLegalDropMoves } from '#lib/game/logic/drops.js';
import { applyMove, applyDrop } from '#lib/game/logic/gameState.js';
import { evaluate, PIECE_VALUES } from './evaluation';
import type { NormalMove, GameMove } from '#lib/game/logic/moves.js';
import type { DropMove } from '#lib/game/logic/drops.js';
import type { CastleMove } from '#lib/game/logic/castling.js';

export type AnyMove = GameMove | DropMove;

/** Order moves for better alpha-beta cutoffs: captures first, drops second, quiet moves last */
export function orderMoves(state: CSCState, moves: AnyMove[]): AnyMove[] {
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

export function applyAnyMove(state: CSCState, move: AnyMove): CSCState {
    if (move.type === 'drop') return applyDrop(state, move);
    return applyMove(state, move as NormalMove | CastleMove);
}

export function allMoves(state: CSCState): AnyMove[] {
    return [...legalMovesForPlayer(state), ...allLegalDropMoves(state)];
}

export function createCapablancaMinimaxHooks(deadline: number): MinimaxHooks<CSCState> {
    return {
        shouldAbort: () => Date.now() > deadline,
        cutoffScore(state, depth) {
            if (state.phase === 'completed' || state.phase === 'pawn_replace' || depth <= 0) {
                return evaluate(state);
            }
            return undefined;
        },
        expand(state) {
            const ordered = orderMoves(state, allMoves(state));
            return {
                maximizing: state.currentPlayer === 0,
                children: ordered.map(move => applyAnyMove(state, move))
            };
        }
    };
}
