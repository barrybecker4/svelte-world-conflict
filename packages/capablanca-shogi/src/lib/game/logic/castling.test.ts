import { describe, expect, it } from 'vitest';
import {
    CASTLE_KING_KINGSIDE,
    CASTLE_KING_QUEENSIDE,
    CASTLE_ROOK_KINGSIDE,
    CASTLE_ROOK_QUEENSIDE
} from '#lib/game/constants.js';
import type { CSCState, Piece } from '#lib/game/types.js';
import { applyMove, legalCastleMoves } from '#lib/game/logic/index.js';

function emptyBoard(): (Piece | null)[][] {
    return Array.from({ length: 8 }, () => new Array(10).fill(null));
}

function makeCastlingState(
    row: number,
    player: 0 | 1,
    kingCol: number,
    qsRookCol: number,
    ksRookCol: number,
    setup: (board: (Piece | null)[][]) => void
): CSCState {
    const board = emptyBoard();
    setup(board);
    return {
        gameId: 'test',
        board,
        currentPlayer: player,
        captures: [[], []],
        castlingRights: [
            { kingside: true, queenside: true },
            { kingside: true, queenside: true }
        ],
        positionHistory: [],
        phase: 'playing',
        pendingPawnSquare: null,
        winner: null,
        initialKingCol: [kingCol, kingCol],
        initialRookCols: [
            [qsRookCol, ksRookCol],
            [qsRookCol, ksRookCol]
        ]
    };
}

describe('legalCastleMoves', () => {
    it('kingside lands on g/f regardless of king starting column', () => {
        const kingCol = 7; // h-file
        const ksRookCol = 9; // j-file
        const state = makeCastlingState(7, 1, kingCol, 1, ksRookCol, board => {
            board[7][kingCol] = { type: 'king', player: 1 };
            board[7][ksRookCol] = { type: 'rook', player: 1 };
            board[7][8] = { type: 'knight', player: 1 };
        });

        expect(legalCastleMoves(state)).toEqual([]);

        const clearState = makeCastlingState(7, 1, kingCol, 1, ksRookCol, board => {
            board[7][kingCol] = { type: 'king', player: 1 };
            board[7][ksRookCol] = { type: 'rook', player: 1 };
        });
        const moves = legalCastleMoves(clearState);
        expect(moves).toHaveLength(1);
        expect(moves[0]).toMatchObject({
            side: 'kingside',
            from: [7, kingCol],
            to: [7, CASTLE_KING_KINGSIDE],
            rookFrom: [7, ksRookCol],
            rookTo: [7, CASTLE_ROOK_KINGSIDE]
        });
    });

    it('queenside lands on c/d regardless of king starting column', () => {
        const kingCol = 5;
        const qsRookCol = 2;
        const state = makeCastlingState(0, 0, kingCol, qsRookCol, 8, board => {
            board[0][kingCol] = { type: 'king', player: 0 };
            board[0][qsRookCol] = { type: 'rook', player: 0 };
        });
        const move = legalCastleMoves(state)[0];
        expect(move).toMatchObject({
            side: 'queenside',
            to: [0, CASTLE_KING_QUEENSIDE],
            rookTo: [0, CASTLE_ROOK_QUEENSIDE]
        });
    });

    it('does not allow castling through check', () => {
        const state = makeCastlingState(0, 0, 4, 1, 8, board => {
            board[0][4] = { type: 'king', player: 0 };
            board[0][8] = { type: 'rook', player: 0 };
            board[7][5] = { type: 'rook', player: 1 };
        });
        expect(legalCastleMoves(state)).toEqual([]);
    });
});

describe('applyMove castle', () => {
    it('moves king and rook to standard squares without removing other pieces', () => {
        const kingCol = 7;
        const ksRookCol = 9;
        const state = makeCastlingState(7, 1, kingCol, 1, ksRookCol, board => {
            board[7][kingCol] = { type: 'king', player: 1 };
            board[7][ksRookCol] = { type: 'rook', player: 1 };
            board[7][0] = { type: 'queen', player: 1 };
        });
        const castle = legalCastleMoves(state)[0];
        const next = applyMove(state, castle);

        expect(next.board[7][CASTLE_KING_KINGSIDE]?.type).toBe('king');
        expect(next.board[7][CASTLE_ROOK_KINGSIDE]?.type).toBe('rook');
        expect(next.board[7][kingCol]).toBeNull();
        expect(next.board[7][ksRookCol]).toBeNull();
        expect(next.board[7][0]?.type).toBe('queen');
    });
});
