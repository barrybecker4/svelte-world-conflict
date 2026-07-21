import { describe, expect, it } from 'vitest';
import { validateBoard } from './validation';
import { isCompleteAndCorrect, filledPercent, collaborativeContributions, contributionBySlotRecord } from './completion';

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

    it('computes collaborative contributions with last-write credit', () => {
        const board = solution.map(row => [...row]);
        const enteredBySlot = givens.map(row => row.map(() => -1));

        enteredBySlot[0]![2] = 0;
        enteredBySlot[0]![3] = 0;
        enteredBySlot[0]![5] = 1;
        enteredBySlot[0]![6] = 1;
        enteredBySlot[0]![7] = 0;
        enteredBySlot[0]![8] = 1;

        const contributions = collaborativeContributions(board, givens, solution, enteredBySlot);
        const slot0 = contributions.find(c => c.slotIndex === 0);
        const slot1 = contributions.find(c => c.slotIndex === 1);

        expect(slot0?.cellCount).toBeGreaterThan(0);
        expect(slot1?.cellCount).toBe(3);
        expect(slot1?.percent).toBeGreaterThan(0);
        expect(contributions[0]!.percent).toBeGreaterThanOrEqual(contributions[contributions.length - 1]!.percent);
    });

    it('excludes givens and uncredited cells from contributions', () => {
        const board = givens.map(row => [...row]);
        board[0]![2] = solution[0]![2]!;
        const enteredBySlot = givens.map(row => row.map(() => -1));
        enteredBySlot[0]![2] = 0;

        const contributions = collaborativeContributions(board, givens, solution, enteredBySlot);
        expect(contributions).toEqual([{ slotIndex: 0, cellCount: 1, percent: 2 }]);
    });

    it('clears attribution when cell is cleared', () => {
        const board = givens.map(row => [...row]);
        const enteredBySlot = givens.map(row => row.map(() => -1));
        enteredBySlot[0]![2] = -1;

        const contributions = collaborativeContributions(board, givens, solution, enteredBySlot);
        expect(contributions).toEqual([]);
    });

    it('maps contributions to a slot-keyed record', () => {
        const record = contributionBySlotRecord([
            { slotIndex: 0, cellCount: 2, percent: 4 },
            { slotIndex: 1, cellCount: 3, percent: 6 }
        ]);
        expect(record).toEqual({
            '0': { percent: 4, cellCount: 2 },
            '1': { percent: 6, cellCount: 3 }
        });
    });
});
