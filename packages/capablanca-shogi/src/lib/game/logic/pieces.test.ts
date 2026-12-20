import { describe, expect, it } from 'vitest';
import type { Piece, Player } from '#lib/game/types.js';
import {
    allAttackedSquares,
    archbishopTargets,
    bishopTargets,
    chancellorTargets,
    findKing,
    knightTargets,
    pieceTargets,
    rookTargets
} from './pieces';

function emptyBoard(): (Piece | null)[][] {
    return Array.from({ length: 8 }, () => new Array(10).fill(null));
}

function sorted(squares: [number, number][]): string[] {
    return squares.map(([r, c]) => `${r},${c}`).sort();
}

describe('archbishopTargets', () => {
    it('combines bishop slides and knight jumps', () => {
        const board = emptyBoard();
        board[3][4] = { type: 'archbishop', player: 0 };
        const actual = archbishopTargets(board, 3, 4, 0);
        const expected = [...bishopTargets(board, 3, 4, 0), ...knightTargets(board, 3, 4, 0)];
        expect(sorted(actual)).toEqual(sorted(expected));
    });

    it('stops bishop slides on blockers but still jumps as a knight', () => {
        const board = emptyBoard();
        board[3][4] = { type: 'archbishop', player: 0 };
        board[4][5] = { type: 'pawn', player: 0 }; // blocks one bishop ray
        board[5][5] = { type: 'pawn', player: 1 }; // knight jump destination occupied by enemy
        const targets = archbishopTargets(board, 3, 4, 0);
        expect(targets).not.toContainEqual([5, 6]); // beyond own blocker on diagonal
        expect(targets).toContainEqual([5, 5]); // knight capture
        expect(targets).toContainEqual([1, 3]); // knight jump
    });

    it('is dispatched through pieceTargets', () => {
        const board = emptyBoard();
        board[2][2] = { type: 'archbishop', player: 1 };
        expect(sorted(pieceTargets(board, 2, 2))).toEqual(sorted(archbishopTargets(board, 2, 2, 1)));
    });
});

describe('chancellorTargets', () => {
    it('combines rook slides and knight jumps', () => {
        const board = emptyBoard();
        board[3][4] = { type: 'chancellor', player: 0 };
        const actual = chancellorTargets(board, 3, 4, 0);
        const expected = [...rookTargets(board, 3, 4, 0), ...knightTargets(board, 3, 4, 0)];
        expect(sorted(actual)).toEqual(sorted(expected));
    });

    it('captures enemy pieces on rook rays and cannot land on own pieces', () => {
        const board = emptyBoard();
        board[3][4] = { type: 'chancellor', player: 0 };
        board[3][7] = { type: 'pawn', player: 1 };
        board[3][1] = { type: 'pawn', player: 0 };
        const targets = chancellorTargets(board, 3, 4, 0);
        expect(targets).toContainEqual([3, 7]);
        expect(targets).not.toContainEqual([3, 1]);
        expect(targets).not.toContainEqual([3, 0]);
        expect(targets).toContainEqual([1, 5]); // knight jump
    });

    it('is dispatched through pieceTargets', () => {
        const board = emptyBoard();
        board[4][4] = { type: 'chancellor', player: 0 };
        expect(sorted(pieceTargets(board, 4, 4))).toEqual(sorted(chancellorTargets(board, 4, 4, 0)));
    });
});

describe('findKing and allAttackedSquares', () => {
    it('locates each king and reports attacked squares used for check detection', () => {
        const board = emptyBoard();
        board[0][4] = { type: 'king', player: 0 };
        board[7][4] = { type: 'king', player: 1 };
        board[3][4] = { type: 'rook', player: 0 };
        expect(findKing(board, 0)).toEqual([0, 4]);
        expect(findKing(board, 1)).toEqual([7, 4]);

        const attacked = allAttackedSquares(board, 0 as Player);
        expect(attacked.has('7,4')).toBe(true); // rook checks black king
        expect(attacked.has('0,3')).toBe(true); // white king adjacency
    });
});
