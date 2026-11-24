import { describe, expect, it } from 'vitest';
import {
    COLUMN_GAP_REM,
    PEG_SIZE_MAX_REM,
    PEG_SIZE_REM,
    canFitEqualColumns,
    fluidPegSizeRem,
    minColumnWidthRem,
    remToPx
} from './columnLayout.js';

describe('fluidPegSizeRem', () => {
    const chrome = 2.85;

    it('caps diameter at 100px so wide boards grow but stay under oversized rows', () => {
        expect(PEG_SIZE_MAX_REM).toBe(6.25);
        expect(remToPx(PEG_SIZE_MAX_REM)).toBe(100);
        const huge = fluidPegSizeRem(200, 4, chrome);
        expect(huge).toBe(PEG_SIZE_MAX_REM);
    });

    it('does not shrink below the floor on a narrow column', () => {
        expect(fluidPegSizeRem(8, 4, chrome)).toBe(PEG_SIZE_REM);
    });

    it('scales between floor and ceil when the column is moderately wide', () => {
        const mid = fluidPegSizeRem(25, 4, chrome);
        expect(mid).toBeGreaterThan(PEG_SIZE_REM);
        expect(mid).toBeLessThan(PEG_SIZE_MAX_REM);
    });

    it('keeps growing past the old 2.75rem cap on a wide single board', () => {
        const wide = fluidPegSizeRem(40, 4, chrome);
        expect(wide).toBeGreaterThan(2.75);
        expect(wide).toBeLessThanOrEqual(PEG_SIZE_MAX_REM);
    });
});

describe('minColumnWidthRem', () => {
    it('grows with positions', () => {
        expect(minColumnWidthRem(5)).toBeGreaterThan(minColumnWidthRem(4));
        expect(minColumnWidthRem(3)).toBeLessThan(minColumnWidthRem(4));
    });

    it('covers num + 4 pegs + badges + padding at base sizes', () => {
        // stack padding 1 + row padding/border 0.825 + num 1.5 + gap 0.5
        // + pegs (4*1.75 + 3*0.35) + gap 0.5 + badges (1.5*2 + 0.35)
        const expected = 1 + 0.825 + 1.5 + 0.5 + (7 + 1.05) + 0.5 + (3 + 0.35);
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
