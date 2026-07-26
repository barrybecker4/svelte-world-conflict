import { describe, expect, it } from 'vitest';
import { applyCellDragEnter, applyCellTap, isAdjacent, wordFromPath } from './boardPath';

const grid = [
    ['C', 'A', 'T', 'S'],
    ['A', 'R', 'E', 'D'],
    ['T', 'O', 'P', 'S'],
    ['Qu', 'I', 'Z', 'X']
];

describe('boardPath', () => {
    it('detects adjacency including diagonals', () => {
        expect(isAdjacent({ r: 0, c: 0 }, { r: 0, c: 1 })).toBe(true);
        expect(isAdjacent({ r: 0, c: 0 }, { r: 1, c: 1 })).toBe(true);
        expect(isAdjacent({ r: 0, c: 0 }, { r: 0, c: 2 })).toBe(false);
    });

    it('starts a path on first tap', () => {
        expect(applyCellTap([], 0, 0, 4)).toEqual([{ r: 0, c: 0 }]);
    });

    it('extends path with adjacent taps', () => {
        const path = applyCellTap([], 0, 0, 4);
        expect(applyCellTap(path, 0, 1, 4)).toEqual([
            { r: 0, c: 0 },
            { r: 0, c: 1 }
        ]);
    });

    it('backtracks when tapping the last cell again', () => {
        const path = [
            { r: 0, c: 0 },
            { r: 0, c: 1 }
        ];
        expect(applyCellTap(path, 0, 1, 4)).toEqual([{ r: 0, c: 0 }]);
    });

    it('truncates when tapping an earlier cell in the path', () => {
        const path = [
            { r: 0, c: 0 },
            { r: 0, c: 1 },
            { r: 0, c: 2 }
        ];
        expect(applyCellTap(path, 0, 1, 4)).toEqual([
            { r: 0, c: 0 },
            { r: 0, c: 1 }
        ]);
    });

    it('restarts path when tapping a non-adjacent cell', () => {
        const path = [{ r: 0, c: 0 }];
        expect(applyCellTap(path, 2, 2, 4)).toEqual([{ r: 2, c: 2 }]);
    });

    it('builds words from path including Qu tiles', () => {
        expect(
            wordFromPath(grid, [
                { r: 3, c: 0 },
                { r: 3, c: 1 },
                { r: 3, c: 2 }
            ])
        ).toBe('QUIZ');
    });

    it('drag-enter starts a path and extends through adjacent cells', () => {
        const start = applyCellDragEnter([], 0, 0, 4);
        expect(start).toEqual([{ r: 0, c: 0 }]);
        expect(applyCellDragEnter(start, 0, 1, 4)).toEqual([
            { r: 0, c: 0 },
            { r: 0, c: 1 }
        ]);
    });

    it('drag-enter ignores non-adjacent cells instead of restarting', () => {
        const path = [{ r: 0, c: 0 }];
        expect(applyCellDragEnter(path, 2, 2, 4)).toEqual([{ r: 0, c: 0 }]);
    });

    it('drag-enter backtracks when re-entering an earlier cell', () => {
        const path = [
            { r: 0, c: 0 },
            { r: 0, c: 1 },
            { r: 0, c: 2 }
        ];
        expect(applyCellDragEnter(path, 0, 1, 4)).toEqual([
            { r: 0, c: 0 },
            { r: 0, c: 1 }
        ]);
    });
});

