import { describe, expect, it } from 'vitest';
import { validateBoard } from './validation';
import { isCompleteAndCorrect, filledPercent } from './completion';

const givens = [
    [5, 3, 0, 0, 7, 0, 0, 0, 0],
    [6, 0, 0, 1, 9, 5, 0, 0, 0],
    [0, 9, 8, 0, 0, 0, 0, 6, 0],
    [8, 0, 0, 0, 6, 0, 0, 0, 3],
    [4, 0, 0, 8, 0, 3, 0, 0, 1],
    [7, 0, 0, 0, 2, 0, 0, 0, 6],
    [0, 6, 0, 0, 0, 0, 2, 8, 0],
    [0, 0, 0, 4, 1, 9, 0, 0, 5],
    [0, 0, 0, 0, 8, 0, 0, 7, 9]
];

const solution = [
    [5, 3, 4, 6, 7, 8, 9, 1, 2],
    [6, 7, 2, 1, 9, 5, 3, 4, 8],
    [1, 9, 8, 3, 4, 2, 5, 6, 7],
    [8, 5, 9, 7, 6, 1, 4, 2, 3],
    [4, 2, 6, 8, 5, 3, 7, 9, 1],
    [7, 1, 3, 9, 2, 4, 8, 5, 6],
    [9, 6, 1, 5, 3, 7, 2, 8, 4],
    [2, 8, 7, 4, 1, 9, 6, 3, 5],
    [3, 4, 5, 2, 8, 6, 1, 7, 9]
];

describe('validation', () => {
    it('marks correct and wrong cells', () => {
        const board = givens.map(row => [...row]);
        board[0]![2] = 4;
        board[0]![3] = 9;
        const result = validateBoard(board, givens, solution);
        expect(result[0]![2]).toBe('correct');
        expect(result[0]![3]).toBe('wrong');
        expect(result[0]![0]).toBe('given');
    });
});

describe('completion', () => {
    it('detects incomplete board', () => {
        const board = givens.map(row => [...row]);
        expect(isCompleteAndCorrect(board, givens, solution)).toBe(false);
    });

    it('detects complete correct board', () => {
        expect(isCompleteAndCorrect(solution, givens, solution)).toBe(true);
    });

    it('computes filled percent', () => {
        const board = givens.map(row => [...row]);
        board[0]![2] = 4;
        expect(filledPercent(board, givens)).toBeGreaterThan(0);
    });
});
