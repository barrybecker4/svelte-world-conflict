import { describe, expect, it } from 'vitest';
import { placeTooltipAboveOrBelow, tooltipMaxWidthPx } from './tooltipPosition';

const opts = { gapPx: 8, marginPx: 8 };

describe('placeTooltipAboveOrBelow', () => {
    it('places tooltip above when room exists', () => {
        const pos = placeTooltipAboveOrBelow(
            { top: 200, bottom: 220, left: 100 },
            { width: 150, height: 40 },
            { width: 1000, height: 800 },
            opts
        );
        expect(pos).toEqual({ left: 100, top: 200 - 8 - 40 });
    });

    it('flips tooltip below when no room above', () => {
        const pos = placeTooltipAboveOrBelow(
            { top: 4, bottom: 30, left: 50 },
            { width: 100, height: 60 },
            { width: 1000, height: 800 },
            opts
        );
        expect(pos.top).toBe(30 + 8);
    });

    it('clamps left to viewport margin when trigger is near right edge', () => {
        const pos = placeTooltipAboveOrBelow(
            { top: 200, bottom: 220, left: 900 },
            { width: 200, height: 40 },
            { width: 1000, height: 800 },
            opts
        );
        expect(pos.left).toBe(1000 - 8 - 200);
    });

    it('clamps left to the left margin when trigger is near left edge', () => {
        const pos = placeTooltipAboveOrBelow(
            { top: 200, bottom: 220, left: -50 },
            { width: 100, height: 40 },
            { width: 1000, height: 800 },
            opts
        );
        expect(pos.left).toBe(8);
    });

    it('prefers above placement even when narrow viewports', () => {
        const pos = placeTooltipAboveOrBelow(
            { top: 80, bottom: 100, left: 10 },
            { width: 200, height: 40 },
            { width: 320, height: 600 },
            opts
        );
        expect(pos.top).toBe(80 - 8 - 40);
        expect(pos.left).toBe(10);
    });
});

describe('tooltipMaxWidthPx', () => {
    it('returns the desired max when viewport is wider', () => {
        expect(tooltipMaxWidthPx(288, 1024, 8)).toBe(288);
    });

    it('shrinks below the desired max on narrow viewports', () => {
        expect(tooltipMaxWidthPx(288, 300, 8)).toBe(300 - 16);
    });

    it('matches the desired max when viewport width is exactly enough', () => {
        expect(tooltipMaxWidthPx(288, 288 + 16, 8)).toBe(288);
    });
});
