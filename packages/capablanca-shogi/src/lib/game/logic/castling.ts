import type { Piece, Player, CSCState } from '$lib/game/types';
import {
    CASTLE_KING_KINGSIDE,
    CASTLE_KING_QUEENSIDE,
    CASTLE_ROOK_KINGSIDE,
    CASTLE_ROOK_QUEENSIDE
} from '$lib/game/constants';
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

function colsStrictlyBetween(a: number, b: number): number[] {
    const min = Math.min(a, b);
    const max = Math.max(a, b);
    const result: number[] = [];
    for (let c = min + 1; c < max; c++) result.push(c);
    return result;
}

function colsKingCrosses(kingCol: number, kingDest: number): number[] {
    const min = Math.min(kingCol, kingDest);
    const max = Math.max(kingCol, kingDest);
    const result: number[] = [];
    for (let c = min + 1; c <= max; c++) result.push(c);
    return result;
}

function squaresBetweenKingAndRookEmpty(
    board: Board,
    row: number,
    kingCol: number,
    rookCol: number
): boolean {
    return colsStrictlyBetween(kingCol, rookCol).every((c) => board[row][c] === null);
}

function castlingDestinationsAvailable(
    board: Board,
    row: number,
    kingCol: number,
    rookCol: number,
    kingDest: number,
    rookDest: number
): boolean {
    if (kingDest !== kingCol) {
        const piece = board[row][kingDest];
        if (piece !== null && kingDest !== rookCol) return false;
    }
    if (rookDest !== rookCol) {
        const piece = board[row][rookDest];
        if (piece !== null && rookDest !== kingCol) return false;
    }
    return true;
}

function kingCastlePathSafe(
    attacked: Set<string>,
    row: number,
    kingCol: number,
    kingDest: number
): boolean {
    return colsKingCrosses(kingCol, kingDest).every((c) => !attacked.has(`${row},${c}`));
}

/**
 * Returns valid castling moves for the current player.
 * Fischer Random rules: king/rook land on standard c/g and d/f files regardless of
 * starting columns. King not in check, doesn't pass through or land on attacked square,
 * all squares between king and castling rook must be empty.
 */
export function legalCastleMoves(state: CSCState): CastleMove[] {
    const player = state.currentPlayer;
    const row = player === 0 ? 0 : 7;
    const rights = state.castlingRights[player];
    const kingCol = state.initialKingCol[player];
    const [qsRookCol, ksRookCol] = state.initialRookCols[player];
    const board = state.board;

    const kingPiece = board[row][kingCol];
    if (!kingPiece || kingPiece.type !== 'king' || kingPiece.player !== player) return [];

    const opponent = (1 - player) as Player;
    const attacked = allAttackedSquares(board, opponent);

    if (attacked.has(`${row},${kingCol}`)) return [];

    const result: CastleMove[] = [];

    if (rights.kingside && kingCol !== CASTLE_KING_KINGSIDE) {
        const rookPiece = board[row][ksRookCol];
        if (rookPiece && rookPiece.type === 'rook' && rookPiece.player === player) {
            const kingDest = CASTLE_KING_KINGSIDE;
            const rookDest = CASTLE_ROOK_KINGSIDE;
            const clear =
                squaresBetweenKingAndRookEmpty(board, row, kingCol, ksRookCol) &&
                castlingDestinationsAvailable(board, row, kingCol, ksRookCol, kingDest, rookDest);
            const noAttack = kingCastlePathSafe(attacked, row, kingCol, kingDest);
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

    if (rights.queenside && kingCol !== CASTLE_KING_QUEENSIDE) {
        const rookPiece = board[row][qsRookCol];
        if (rookPiece && rookPiece.type === 'rook' && rookPiece.player === player) {
            const kingDest = CASTLE_KING_QUEENSIDE;
            const rookDest = CASTLE_ROOK_QUEENSIDE;
            const clear =
                squaresBetweenKingAndRookEmpty(board, row, kingCol, qsRookCol) &&
                castlingDestinationsAvailable(board, row, kingCol, qsRookCol, kingDest, rookDest);
            const noAttack = kingCastlePathSafe(attacked, row, kingCol, kingDest);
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
