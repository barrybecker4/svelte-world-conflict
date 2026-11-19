import type { PieceType, Player, CSCState } from '#lib/game/types.js';
import { BOARD_ROWS, BOARD_COLS } from '#lib/game/constants.js';

export const PIECE_VALUES: Record<PieceType, number> = {
    pawn: 100,
    knight: 320,
    bishop: 350,
    rook: 500,
    archbishop: 750, // bishop + knight
    chancellor: 850, // rook + knight
    queen: 900,
    king: 100000
};

/** Piece-square tables (from white's perspective, row 0 = white's back rank) */
const PAWN_PST: number[][] = [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
    [10, 10, 15, 20, 20, 20, 20, 15, 10, 10],
    [15, 15, 20, 25, 30, 30, 25, 20, 15, 15],
    [20, 20, 25, 30, 35, 35, 30, 25, 20, 20],
    [25, 25, 30, 35, 40, 40, 35, 30, 25, 25],
    [30, 30, 35, 40, 45, 45, 40, 35, 30, 30],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
];

const KNIGHT_PST: number[][] = [
    [-50, -40, -30, -25, -25, -25, -25, -30, -40, -50],
    [-40, -20, 0, 5, 5, 5, 5, 0, -20, -40],
    [-30, 5, 10, 15, 15, 15, 15, 10, 5, -30],
    [-25, 5, 15, 20, 20, 20, 20, 15, 5, -25],
    [-25, 5, 15, 20, 20, 20, 20, 15, 5, -25],
    [-30, 5, 10, 15, 15, 15, 15, 10, 5, -30],
    [-40, -20, 0, 5, 5, 5, 5, 0, -20, -40],
    [-50, -40, -30, -25, -25, -25, -25, -30, -40, -50]
];

const KING_PST_EARLY: number[][] = [
    [30, 30, 20, 10, 10, 10, 10, 20, 30, 30],
    [20, 20, 10, 0, 0, 0, 0, 10, 20, 20],
    [-10, -20, -20, -20, -20, -20, -20, -20, -20, -10],
    [-20, -30, -30, -40, -40, -40, -40, -30, -30, -20],
    [-30, -40, -40, -50, -50, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -50, -50, -40, -40, -30]
];

/**
 * Evaluates the position from White's (player 0) perspective.
 * Positive = good for white, negative = good for black.
 */
export function evaluate(state: CSCState): number {
    if (state.winner === 'draw') return 0;
    if (state.winner === 0) return 100000;
    if (state.winner === 1) return -100000;

    let score = 0;

    // Material on the board
    for (let r = 0; r < BOARD_ROWS; r++) {
        for (let c = 0; c < BOARD_COLS; c++) {
            const piece = state.board[r][c];
            if (!piece) continue;
            const value = PIECE_VALUES[piece.type];
            let pst = 0;
            const pstRow = piece.player === 0 ? r : BOARD_ROWS - 1 - r;
            if (piece.type === 'pawn') pst = PAWN_PST[pstRow][c];
            else if (piece.type === 'knight') pst = KNIGHT_PST[pstRow][c];
            else if (piece.type === 'king') pst = KING_PST_EARLY[pstRow][c];
            score += piece.player === 0 ? value + pst : -(value + pst);
        }
    }

    // Material in hand (drops are valuable)
    for (const t of state.captures[0]) score += PIECE_VALUES[t] * 0.9;
    for (const t of state.captures[1]) score -= PIECE_VALUES[t] * 0.9;

    return score;
}
