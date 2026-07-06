import { describe, expect, it } from 'vitest';
import { solveGrid, countSolutions, generateFullSolution } from './solver';
import { generatePuzzle } from './generator';

const PUZZLE_9X9 = [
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

const SOLUTION_9X9 = [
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

describe('solver', () => {
    it('solves a known 9x9 puzzle', () => {
        const solved = solveGrid(PUZZLE_9X9);
        expect(solved).toEqual(SOLUTION_9X9);
    });

    it('generates a full 9x9 solution', () => {
        const solution = generateFullSolution(9, 42);
        expect(solution.length).toBe(9);
        expect(solution.every(row => row.every(v => v >= 1 && v <= 9))).toBe(true);
        expect(
            countSolutions(
                solution.map(r => [...r]),
                2
            )
        ).toBe(1);
    });

    it('generates a full 4x4 solution', () => {
        const solution = generateFullSolution(4, 7);
        expect(solution.length).toBe(4);
        expect(solution.every(row => row.every(v => v >= 1 && v <= 4))).toBe(true);
        expect(
            countSolutions(
                solution.map(r => [...r]),
                2
            )
        ).toBe(1);
    });

    it('generates a full 16x16 solution', () => {
        const solution = generateFullSolution(16, 99);
        expect(solution.length).toBe(16);
        expect(solution.every(row => row.every(v => v >= 1 && v <= 16))).toBe(true);
    });
});

describe('generator', () => {
    it('generates puzzle with unique solution within clue tier', () => {
        const { givens, solution, clueCount } = generatePuzzle(9, 'medium', 12345);
        expect(givens.length).toBe(9);
        expect(solution).not.toBeNull();
        expect(clueCount).toBeGreaterThanOrEqual(32);
        expect(clueCount).toBeLessThanOrEqual(45);
        expect(countSolutions(givens, 2)).toBe(1);
        const solved = solveGrid(givens);
        expect(solved).toEqual(solution);
    });
});
