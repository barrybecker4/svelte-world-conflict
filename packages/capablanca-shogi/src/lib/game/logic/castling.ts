import type { Piece, Player, CSCState } from '$lib/game/types';
import { BOARD_COLS } from '$lib/game/constants';
import { allAttackedSquares } from './pieces';

type Board = (Piece | null)[][];
type Sq = [number, number];

export interface CastleMove {
    type: 'castle';
    side: 'kingside' | 'queenside';
    from: Sq;
    to: Sq;
    rookFrom: Sq;
    rookTo: Sq;
}

function colsBetween(a: number, b: number): number[] {
    const min = Math.min(a, b);
    const max = Math.max(a, b);
    const result: number[] = [];
    for (let c = min + 1; c < max; c++) result.push(c);
    return result;
}

/**
 * Returns valid castling moves for the current player.
 * Standard rules: king not in check, doesn't pass through or land on attacked square,
 * all squares between king and rook must be empty.
 */
export function legalCastleMoves(state: CSCState): CastleMove[] {
    const player = state.currentPlayer;
    const row = player === 0 ? 0 : 7;
    const rights = state.castlingRights[player];
    const kingCol = state.initialKingCol[player];
    const [qsRookCol, ksRookCol] = state.initialRookCols[player];
    const board = state.board;

    // Check king is still there
    const kingPiece = board[row][kingCol];
    if (!kingPiece || kingPiece.type !== 'king' || kingPiece.player !== player) return [];

    const opponent = (1 - player) as Player;
    const attacked = allAttackedSquares(board, opponent);

    // King can't castle while in check
    if (attacked.has(`${row},${kingCol}`)) return [];

    const result: CastleMove[] = [];

    // Kingside: king moves to kingCol + 2, rook moves to kingCol + 1
    if (rights.kingside) {
        const rookPiece = board[row][ksRookCol];
        if (rookPiece && rookPiece.type === 'rook' && rookPiece.player === player) {
            const kingDest = kingCol + 2;
            const rookDest = kingCol + 1;
            if (kingDest < BOARD_COLS) {
                const between = colsBetween(kingCol, ksRookCol);
                const clear = between.every((c) => board[row][c] === null || c === kingDest || c === rookDest);
                // King must not pass through or land on attacked square
                const kingPath = colsBetween(kingCol, kingDest);
                const noAttack = [kingDest, ...kingPath].every((c) => !attacked.has(`${row},${c}`));
                if (clear && noAttack) {
                    result.push({
                        type: 'castle',
                        side: 'kingside',
                        from: [row, kingCol],
                        to: [row, kingDest],
                        rookFrom: [row, ksRookCol],
                        rookTo: [row, rookDest]
                    });
                }
            }
        }
    }

    // Queenside: king moves to kingCol - 2, rook moves to kingCol - 1
    if (rights.queenside) {
        const rookPiece = board[row][qsRookCol];
        if (rookPiece && rookPiece.type === 'rook' && rookPiece.player === player) {
            const kingDest = kingCol - 2;
            const rookDest = kingCol - 1;
            if (kingDest >= 0) {
                const between = colsBetween(qsRookCol, kingCol);
                const clear = between.every((c) => board[row][c] === null || c === kingDest || c === rookDest);
                const kingPath = colsBetween(kingDest, kingCol);
                const noAttack = [kingDest, ...kingPath].every((c) => !attacked.has(`${row},${c}`));
                if (clear && noAttack) {
                    result.push({
                        type: 'castle',
                        side: 'queenside',
                        from: [row, kingCol],
                        to: [row, kingDest],
                        rookFrom: [row, qsRookCol],
                        rookTo: [row, rookDest]
                    });
                }
            }
        }
    }

    return result;
}

/**
 * Updates castling rights after a king or rook move.
 */
export function updateCastlingRights(
    rights: CSCState['castlingRights'],
    player: Player,
    fromCol: number,
    initialKingCol: number,
    initialRookCols: [number, number]
): CSCState['castlingRights'] {
    const [qs, ks] = initialRookCols;
    const updated = [...rights] as CSCState['castlingRights'];
    const r = { ...rights[player] };

    if (fromCol === initialKingCol) {
        r.kingside = false;
        r.queenside = false;
    } else if (fromCol === qs) {
        r.queenside = false;
    } else if (fromCol === ks) {
        r.kingside = false;
    }

    updated[player] = r;
    return updated;
}
