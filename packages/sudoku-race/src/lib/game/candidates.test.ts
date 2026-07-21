import { describe, expect, it } from 'vitest';
import { createEmptyGrid } from './grid/grid';
import { getCandidatesByCell } from './candidates';

describe('getCandidatesByCell', () => {
    it('lists valid digits for an empty cell on a partial board', () => {
        const board = createEmptyGrid(9);
        board[0]![0] = 1;
        board[0]![1] = 2;
        board[1]![0] = 3;

        const candidates = getCandidatesByCell(board, 9);
        expect(candidates['0,2']).toEqual([4, 5, 6, 7, 8, 9]);
    });

    it('omits filled cells', () => {
        const board = createEmptyGrid(9);
        board[4]![4] = 5;

        const candidates = getCandidatesByCell(board, 9);
        expect(candidates['4,4']).toBeUndefined();
        expect(candidates['4,5']?.length).toBeGreaterThan(0);
    });

    it('returns empty map for a contradictory board', () => {
        const board = createEmptyGrid(9);
        board[0]![0] = 5;
        board[0]![1] = 5;

        expect(getCandidatesByCell(board, 9)).toEqual({});
    });
});
