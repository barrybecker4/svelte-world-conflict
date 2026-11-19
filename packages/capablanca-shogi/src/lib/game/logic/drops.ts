import type { Piece, PieceType, Player, CSCState } from '#lib/game/types.js';
import { BOARD_ROWS, BOARD_COLS } from '#lib/game/constants.js';
import { findKing, kingTargets, allAttackedSquares } from './pieces';

type Board = (Piece | null)[][];

export interface DropMove {
    type: 'drop';
    pieceType: PieceType;
    to: [number, number];
}

/** Far rank row for each player's pawns */
function pawnFarRank(player: Player): number {
    return player === 0 ? 7 : 0;
}

/** Check if player already has a pawn on a given file */
function ownPawnOnFile(board: Board, player: Player, col: number): boolean {
    for (let r = 0; r < BOARD_ROWS; r++) {
        const p = board[r][col];
        if (p && p.type === 'pawn' && p.player === player) return true;
    }
    return false;
}

/**
 * Check for pawn-drop that would create an inescapable king threat.
 * A pawn drop is illegal if it directly attacks the opponent king AND
 * the king has no square to move to that is not also attacked.
 * (Simplified Shogi "no pawn-drop checkmate" rule.)
 */
function isPawnDropIllegalThreat(board: Board, player: Player, dropRow: number, dropCol: number): boolean {
    const opponent = (1 - player) as Player;
    const pawnAttackRow = player === 0 ? dropRow + 1 : dropRow - 1;

    const kingPos = findKing(board, opponent);
    if (!kingPos) return false;
    const [kr, kc] = kingPos;

    // Does dropped pawn attack the king?
    if (pawnAttackRow !== kr || dropCol !== kc) return false;

    // Pawn does attack the king. Check if the king has ANY escape square.
    // We temporarily place the pawn to check
    const testBoard: Board = board.map(row => [...row]);
    testBoard[dropRow][dropCol] = { type: 'pawn', player };

    const kingMoves = kingTargets(testBoard, kr, kc, opponent);
    if (kingMoves.length > 0) return false; // King can escape

    // King has no move: this is an illegal pawn drop
    return true;
}

/**
 * Returns all legal drop squares for a given piece type in the current player's hand.
 */
export function legalDropSquares(state: CSCState, pieceType: PieceType): [number, number][] {
    const player = state.currentPlayer;
    const hand = state.captures[player];
    if (!hand.includes(pieceType)) return [];

    const board = state.board;
    const result: [number, number][] = [];

    for (let r = 0; r < BOARD_ROWS; r++) {
        for (let c = 0; c < BOARD_COLS; c++) {
            if (board[r][c] !== null) continue; // must be empty

            if (pieceType === 'pawn') {
                // No pawn on far rank
                if (r === pawnFarRank(player)) continue;
                // No two own pawns on same file
                if (ownPawnOnFile(board, player, c)) continue;
                // No pawn-drop that creates inescapable king threat
                if (isPawnDropIllegalThreat(board, player, r, c)) continue;
            }

            result.push([r, c]);
        }
    }

    return result;
}

/** Returns all legal drop moves for the current player across all hand pieces */
export function allLegalDropMoves(state: CSCState): DropMove[] {
    const player = state.currentPlayer;
    const hand = state.captures[player];
    if (hand.length === 0) return [];

    // Deduplicate piece types so we don't generate duplicate drops
    const uniqueTypes = [...new Set(hand)];
    const result: DropMove[] = [];

    for (const pieceType of uniqueTypes) {
        const squares = legalDropSquares(state, pieceType);
        for (const to of squares) {
            result.push({ type: 'drop', pieceType, to });
        }
    }

    return result;
}
