import { describe, expect, it } from 'vitest';
import {
    COLUMN_GAP_REM,
    canFitEqualColumns,
    minColumnWidthRem,
    remToPx
} from './columnLayout.js';

describe('minColumnWidthRem', () => {
    it('grows with positions', () => {
        expect(minColumnWidthRem(5)).toBeGreaterThan(minColumnWidthRem(4));
        expect(minColumnWidthRem(3)).toBeLessThan(minColumnWidthRem(4));
    });

    it('covers num + 4 pegs + badges + padding at base sizes', () => {
        // padding 1 + num 1.5 + gap 0.5 + pegs (4*1.75 + 3*0.35) + gap 0.5 + badges (1.5*2 + 0.35)
        const expected = 1 + 1.5 + 0.5 + (7 + 1.05) + 0.5 + (3 + 0.35);
        expect(minColumnWidthRem(4)).toBeCloseTo(expected);
    });
});

describe('canFitEqualColumns', () => {
    const positions = 4;
    const minCol = remToPx(minColumnWidthRem(positions));
    const gap = remToPx(COLUMN_GAP_REM);

    it('fits when width covers N mins plus gaps', () => {
        const n = 3;
        const width = n * minCol + (n - 1) * gap;
        expect(canFitEqualColumns(width, n, positions)).toBe(true);
    });

    it('does not fit when one pixel under threshold', () => {
        const n = 3;
        const width = n * minCol + (n - 1) * gap - 1;
        expect(canFitEqualColumns(width, n, positions)).toBe(false);
    });

    it('allows a single column in a narrow container if min width is met', () => {
        expect(canFitEqualColumns(minCol, 1, positions)).toBe(true);
        expect(canFitEqualColumns(minCol - 1, 1, positions)).toBe(false);
    });

    it('treats zero columns as fitting', () => {
        expect(canFitEqualColumns(0, 0, positions)).toBe(true);
    });

    it('rejects non-positive container width when columns exist', () => {
        expect(canFitEqualColumns(0, 2, positions)).toBe(false);
    });

    it('requires more width for more positions', () => {
        const n = 3;
        const widthFor4 = n * remToPx(minColumnWidthRem(4)) + (n - 1) * gap;
        expect(canFitEqualColumns(widthFor4, n, 4)).toBe(true);
        expect(canFitEqualColumns(widthFor4, n, 7)).toBe(false);
    });
});
