import { describe, expect, it } from 'vitest';
import type { CSCState, Piece, PieceType } from '#lib/game/types.js';
import { applyDrop, applyMove, applyPawnReplace, hasNoLegalMoves } from './gameState';

function emptyBoard(): (Piece | null)[][] {
    return Array.from({ length: 8 }, () => new Array(10).fill(null));
}

function makeState(setup: (board: (Piece | null)[][]) => void, currentPlayer: 0 | 1 = 0): CSCState {
    const board = emptyBoard();
    setup(board);
    return {
        gameId: 'csc-test',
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

describe('king capture win (checkmate equivalent)', () => {
    it('completes the game when the opponent king is captured', () => {
        const state = makeState(board => {
            board[0][0] = { type: 'king', player: 0 };
            board[3][3] = { type: 'rook', player: 0 };
            board[3][7] = { type: 'king', player: 1 };
        });
        const next = applyMove(state, { type: 'move', from: [3, 3], to: [3, 7] });
        expect(next.phase).toBe('completed');
        expect(next.winner).toBe(0);
        expect(next.board[3][7]).toEqual({ type: 'rook', player: 0 });
        expect(next.captures[0]).toContain('king');
    });
});

describe('stalemate / no-legal-moves draw', () => {
    it('draws when the side to move has no moves and an empty hand', () => {
        // Black king boxed in by its own pawns (no forward moves, empty hand).
        // White's quiet king move leaves Black with zero legal moves → draw.
        const state = makeState(board => {
            board[5][5] = { type: 'king', player: 0 };
            board[5][6] = { type: 'knight', player: 0 };
            board[0][0] = { type: 'king', player: 1 };
            board[0][1] = { type: 'pawn', player: 1 };
            board[1][0] = { type: 'pawn', player: 1 };
            board[1][1] = { type: 'pawn', player: 1 };
        });
        const after = applyMove(state, { type: 'move', from: [5, 6], to: [3, 5] });
        expect(after.currentPlayer).toBe(1);
        expect(hasNoLegalMoves(after)).toBe(true);
        expect(after.phase).toBe('completed');
        expect(after.winner).toBe('draw');
    });
});

describe('pawn promotion', () => {
    it('enters pawn_replace when a white pawn reaches the far rank', () => {
        const state = makeState(board => {
            board[0][0] = { type: 'king', player: 0 };
            board[7][0] = { type: 'king', player: 1 };
            board[6][4] = { type: 'pawn', player: 0 };
        });
        const next = applyMove(state, { type: 'move', from: [6, 4], to: [7, 4] });
        expect(next.phase).toBe('pawn_replace');
        expect(next.pendingPawnSquare).toEqual([7, 4]);
        expect(next.currentPlayer).toBe(0);
        expect(next.winner).toBeNull();
    });

    it('promotes to chancellor or archbishop and flips the turn', () => {
        const pending = makeState(board => {
            board[0][0] = { type: 'king', player: 0 };
            board[7][0] = { type: 'king', player: 1 };
            board[7][4] = { type: 'pawn', player: 0 };
        });
        pending.phase = 'pawn_replace';
        pending.pendingPawnSquare = [7, 4];

        for (const piece of ['chancellor', 'archbishop'] as PieceType[]) {
            const next = applyPawnReplace({ ...pending, board: pending.board.map(r => [...r]) }, piece);
            expect(next.phase).toBe('playing');
            expect(next.pendingPawnSquare).toBeNull();
            expect(next.board[7][4]).toEqual({ type: piece, player: 0 });
            expect(next.currentPlayer).toBe(1);
        }
    });

    it('rejects non-promotable types and wrong phase', () => {
        const playing = makeState(board => {
            board[0][0] = { type: 'king', player: 0 };
            board[7][0] = { type: 'king', player: 1 };
            board[7][4] = { type: 'pawn', player: 0 };
        });
        expect(applyPawnReplace(playing, 'queen')).toBe(playing);

        const pending = { ...playing, phase: 'pawn_replace' as const, pendingPawnSquare: [7, 4] as [number, number] };
        expect(applyPawnReplace(pending, 'king')).toBe(pending);
        expect(applyPawnReplace(pending, 'pawn')).toBe(pending);
    });

    it('enters pawn_replace for black pawns on the white back rank', () => {
        const state = makeState(
            board => {
                board[0][0] = { type: 'king', player: 0 };
                board[7][0] = { type: 'king', player: 1 };
                board[1][3] = { type: 'pawn', player: 1 };
            },
            1
        );
        const next = applyMove(state, { type: 'move', from: [1, 3], to: [0, 3] });
        expect(next.phase).toBe('pawn_replace');
        expect(next.pendingPawnSquare).toEqual([0, 3]);
        expect(next.currentPlayer).toBe(1);
    });
});

describe('applyDrop game-end transitions', () => {
    it('keeps playing after a normal drop and switches sides', () => {
        const state = makeState(board => {
            board[0][4] = { type: 'king', player: 0 };
            board[7][4] = { type: 'king', player: 1 };
        });
        state.captures = [['knight'], []];
        const next = applyDrop(state, { type: 'drop', pieceType: 'knight', to: [3, 3] });
        expect(next.phase).toBe('playing');
        expect(next.currentPlayer).toBe(1);
        expect(next.board[3][3]).toEqual({ type: 'knight', player: 0 });
        expect(next.captures[0]).toEqual([]);
    });
});
