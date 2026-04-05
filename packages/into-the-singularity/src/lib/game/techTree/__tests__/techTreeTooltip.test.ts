import { describe, expect, it } from 'vitest';
import { clampTooltipPosition } from '../techTreeTooltip';

describe('clampTooltipPosition', () => {
    it('shifts right when tooltip overflows left edge', () => {
        const tr = { left: 2, right: 52, top: 10, bottom: 40 } as DOMRectReadOnly;
        const { leftPx } = clampTooltipPosition(25, 100, tr, 400, 300);
        expect(leftPx).toBe(25 + (8 - 2));
    });

    it('shifts left when tooltip overflows right edge', () => {
        const tr = { left: 360, right: 410, top: 10, bottom: 40 } as DOMRectReadOnly;
        const { leftPx } = clampTooltipPosition(385, 100, tr, 400, 300);
        expect(leftPx).toBe(385 - (410 - (400 - 8)));
    });
});
