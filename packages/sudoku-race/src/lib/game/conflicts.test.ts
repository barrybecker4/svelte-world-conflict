import { describe, expect, it } from 'vitest';
import { createEmptyGrid } from './grid/grid';
import { findDigitConflicts } from './conflicts';

describe('findDigitConflicts', () => {
    it('returns no conflicts for an empty cell', () => {
        const board = createEmptyGrid(9);
        expect(findDigitConflicts(board, 0, 0, 9)).toEqual({
            conflicts: [],
            summary: '',
            peerKeys: new Set()
        });
    });

    it('detects a same-digit conflict in a row', () => {
        const board = createEmptyGrid(9);
        board[0]![0] = 7;
        board[0]![5] = 7;
        const result = findDigitConflicts(board, 0, 0, 9);
        expect(result.conflicts).toEqual([{ unit: 'row', peers: [{ row: 0, col: 5 }] }]);
        expect(result.summary).toBe('Conflicts with another 7 in this row');
        expect([...result.peerKeys]).toEqual(['0,5']);
    });

    it('detects column and box conflicts together', () => {
        const board = createEmptyGrid(9);
        board[1]![1] = 3;
        board[4]![1] = 3; // same column
        board[2]![2] = 3; // same box (top-left)
        const result = findDigitConflicts(board, 1, 1, 9);
        expect(result.conflicts.map(c => c.unit).sort()).toEqual(['box', 'column']);
        expect(result.summary).toContain('column');
        expect(result.summary).toContain('box');
        expect(result.peerKeys.has('4,1')).toBe(true);
        expect(result.peerKeys.has('2,2')).toBe(true);
    });

    it('formats hex digits for 16x16', () => {
        const board = createEmptyGrid(16);
        board[0]![0] = 10;
        board[0]![8] = 10; // same row, different box
        const result = findDigitConflicts(board, 0, 0, 16);
        expect(result.summary).toBe('Conflicts with another A in this row');
    });
});
