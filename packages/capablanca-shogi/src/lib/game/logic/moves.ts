import type { Piece, Player, CSCState } from '#lib/game/types.js';
import { pieceTargets } from './pieces';
import { legalCastleMoves, type CastleMove } from './castling';
import { BOARD_ROWS, BOARD_COLS } from '#lib/game/constants.js';

type Board = (Piece | null)[][];

export interface NormalMove {
    type: 'move';
    from: [number, number];
    to: [number, number];
}

export type GameMove = NormalMove | CastleMove;

/** All legal piece moves for the current player (no check validation since win = capture) */
export function legalMovesForPlayer(state: CSCState): GameMove[] {
    const player = state.currentPlayer;
    const board = state.board;
    const result: GameMove[] = [];

    for (let r = 0; r < BOARD_ROWS; r++) {
        for (let c = 0; c < BOARD_COLS; c++) {
            const piece = board[r][c];
            if (!piece || piece.player !== player) continue;
            const targets = pieceTargets(board, r, c);
            for (const [tr, tc] of targets) {
                result.push({ type: 'move', from: [r, c], to: [tr, tc] });
            }
        }
    }

    // Castling
    result.push(...legalCastleMoves(state));

    return result;
}

/** Legal moves from a specific square */
export function legalMovesFrom(state: CSCState, fromRow: number, fromCol: number): GameMove[] {
    const piece = state.board[fromRow][fromCol];
    if (!piece || piece.player !== state.currentPlayer) return [];

    const moves: GameMove[] = pieceTargets(state.board, fromRow, fromCol).map(to => ({
        type: 'move' as const,
        from: [fromRow, fromCol] as [number, number],
        to
    }));

    // Include castling if piece is a king
    if (piece.type === 'king') {
        moves.push(...legalCastleMoves(state));
    }

    return moves;
}

/** Returns target squares only (for UI highlight) from a given square */
export function targetSquaresFrom(state: CSCState, fromRow: number, fromCol: number): [number, number][] {
    return legalMovesFrom(state, fromRow, fromCol).map(m => m.to);
}
