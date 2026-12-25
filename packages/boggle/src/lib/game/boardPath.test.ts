import { describe, expect, it } from 'vitest';
import {
    applyCellDragEnter,
    applyCellTap,
    cellFromPointInset,
    isAdjacent,
    wordFromPath,
    type CellRect
} from './boardPath';

const grid = [
    ['C', 'A', 'T', 'S'],
    ['A', 'R', 'E', 'D'],
    ['T', 'O', 'P', 'S'],
    ['Qu', 'I', 'Z', 'X']
];

function makeRects(size: number, cell = 100, gap = 10): CellRect[][] {
    return Array.from({ length: size }, (_, r) =>
        Array.from({ length: size }, (_, c) => ({
            left: c * (cell + gap),
            top: r * (cell + gap),
            width: cell,
            height: cell
        }))
    );
}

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

    it('drag-enter backtracks only when re-entering the previous cell', () => {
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

    it('drag-enter ignores re-entering an older path cell', () => {
        const path = [
            { r: 0, c: 0 },
            { r: 0, c: 1 },
            { r: 0, c: 2 },
            { r: 1, c: 2 }
        ];
        expect(applyCellDragEnter(path, 0, 0, 4)).toEqual(path);
        expect(applyCellDragEnter(path, 0, 1, 4)).toEqual(path);
    });
});

describe('cellFromPointInset', () => {
    const rects = makeRects(2, 100, 10);

    it('hits the cell whose inset region contains the point', () => {
        // Center of (0,0): left=0, top=0, size=100 → (50, 50)
        expect(cellFromPointInset(50, 50, rects)).toEqual({ r: 0, c: 0 });
        // Center of (0,1): left=110, top=0 → (160, 50)
        expect(cellFromPointInset(160, 50, rects)).toEqual({ r: 0, c: 1 });
    });

    it('ignores points near a cell edge outside the inset', () => {
        // With inset 0.65, half hit = 32.5; edge at x=1 is outside inset of cell (0,0)
        expect(cellFromPointInset(1, 50, rects)).toBeNull();
        // Gap between (0,0) and (0,1): x=105
        expect(cellFromPointInset(105, 50, rects)).toBeNull();
    });

    it('picks the nearest center when insets overlap a point', () => {
        // Point slightly closer to (0,0) center than (0,1)
        expect(cellFromPointInset(50, 50, rects, 1)).toEqual({ r: 0, c: 0 });
    });
});
