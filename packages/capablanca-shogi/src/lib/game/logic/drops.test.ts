import { describe, expect, it } from 'vitest';
import type { CSCState, Piece } from '#lib/game/types.js';
import { allLegalDropMoves, legalDropSquares } from './drops';

function emptyBoard(): (Piece | null)[][] {
    return Array.from({ length: 8 }, () => new Array(10).fill(null));
}

function makeState(setup: (board: (Piece | null)[][]) => void, currentPlayer: 0 | 1 = 0): CSCState {
    const board = emptyBoard();
    setup(board);
    return {
        gameId: 'drop-test',
        board,
        currentPlayer,
        captures: [[], []],
        castlingRights: [
            { kingside: false, queenside: false },
            { kingside: false, queenside: false }
        ],
        positionHistory: [],
        phase: 'playing',
        pendingPawnSquare: null,
        winner: null,
        initialKingCol: [4, 4],
        initialRookCols: [
            [0, 9],
            [0, 9]
        ]
    };
}

describe('legalDropSquares', () => {
    it('allows chancellor and archbishop drops on empty squares', () => {
        const state = makeState(board => {
            board[0][0] = { type: 'king', player: 0 };
            board[7][0] = { type: 'king', player: 1 };
            board[3][3] = { type: 'pawn', player: 0 };
        });
        state.captures = [['chancellor', 'archbishop'], []];
        const chancellorSquares = legalDropSquares(state, 'chancellor');
        const archbishopSquares = legalDropSquares(state, 'archbishop');
        expect(chancellorSquares).toContainEqual([4, 4]);
        expect(chancellorSquares).not.toContainEqual([3, 3]);
        expect(archbishopSquares).toContainEqual([4, 4]);
        expect(allLegalDropMoves(state).some(m => m.pieceType === 'chancellor')).toBe(true);
        expect(allLegalDropMoves(state).some(m => m.pieceType === 'archbishop')).toBe(true);
    });

    it('rejects pawn drops on the far rank or onto a file that already has an own pawn', () => {
        const state = makeState(board => {
            board[0][0] = { type: 'king', player: 0 };
            board[7][0] = { type: 'king', player: 1 };
            board[2][4] = { type: 'pawn', player: 0 };
        });
        state.captures = [['pawn'], []];
        const squares = legalDropSquares(state, 'pawn');
        expect(squares.some(([r]) => r === 7)).toBe(false);
        expect(squares.some(([, c]) => c === 4)).toBe(false);
    });

    it('returns no drops when the piece is not in hand', () => {
        const state = makeState(board => {
            board[0][0] = { type: 'king', player: 0 };
            board[7][0] = { type: 'king', player: 1 };
        });
        expect(legalDropSquares(state, 'queen')).toEqual([]);
        expect(allLegalDropMoves(state)).toEqual([]);
    });
});
