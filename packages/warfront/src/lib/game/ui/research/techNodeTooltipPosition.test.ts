import { describe, expect, it } from 'vitest';
import { clampTooltipPosition } from './techNodeTooltipPosition';

const bounds = { left: 0, right: 400, top: 0, bottom: 300 };

describe('clampTooltipPosition', () => {
    it('shifts right when tooltip overflows left edge', () => {
        const tip = { left: 2, right: 52, top: 10, bottom: 40 };
        const { leftPx } = clampTooltipPosition(25, 100, tip, bounds);
        expect(leftPx).toBe(25 + (8 - 2));
    });

    it('shifts left when tooltip overflows right edge', () => {
        const tip = { left: 360, right: 410, top: 10, bottom: 40 };
        const { leftPx } = clampTooltipPosition(385, 100, tip, bounds);
        expect(leftPx).toBe(385 - (410 - (400 - 8)));
    });

    it('shifts up when tooltip overflows bottom edge', () => {
        const tip = { left: 100, right: 200, top: 260, bottom: 310 };
        const { topPx } = clampTooltipPosition(150, 260, tip, bounds);
        expect(topPx).toBe(260 - (310 - (300 - 8)));
    });

    it('shifts down when tooltip overflows top edge', () => {
        const tip = { left: 100, right: 200, top: 2, bottom: 52 };
        const { topPx } = clampTooltipPosition(150, 2, tip, bounds);
        expect(topPx).toBe(2 + (8 - 2));
    });

    it('leaves room when already inside bounds', () => {
        const tip = { left: 100, right: 200, top: 50, bottom: 120 };
        expect(clampTooltipPosition(150, 50, tip, bounds)).toEqual({ leftPx: 150, topPx: 50 });
    });
});
