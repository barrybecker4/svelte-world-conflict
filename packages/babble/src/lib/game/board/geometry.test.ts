import { describe, expect, it } from 'vitest';
import { BOARD_SIZE, CENTER } from '../constants';
import { createEmptyBoard } from './tiles';
import {
    cellKey,
    cellLetter,
    hasOrthogonalNeighbor,
    inBounds,
    isBoardEmpty
} from './geometry';

describe('board geometry', () => {
    it('inBounds respects BOARD_SIZE', () => {
        expect(inBounds(0, 0)).toBe(true);
        expect(inBounds(CENTER, CENTER)).toBe(true);
        expect(inBounds(-1, 0)).toBe(false);
        expect(inBounds(0, BOARD_SIZE)).toBe(false);
    });

    it('cellKey and emptiness', () => {
        expect(cellKey(3, 4)).toBe('3,4');
        const board = createEmptyBoard();
        expect(isBoardEmpty(board)).toBe(true);
        board[1][1] = { letter: 'A', isBlank: false, tileId: 't' };
        expect(isBoardEmpty(board)).toBe(false);
        expect(cellLetter(board, 1, 1)).toBe('A');
        expect(hasOrthogonalNeighbor(board, 1, 2)).toBe(true);
        expect(hasOrthogonalNeighbor(board, 5, 5)).toBe(false);
    });
});
