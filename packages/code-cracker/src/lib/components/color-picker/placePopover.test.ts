import { describe, expect, it } from 'vitest';
import { computePopoverPlacement } from './placePopover.js';

describe('computePopoverPlacement', () => {
    it('places below when there is room', () => {
        const result = computePopoverPlacement({
            slotRect: { top: 100, bottom: 140, left: 200, width: 40 },
            popRect: { width: 120, height: 80 },
            viewport: { width: 800, height: 600 }
        });
        expect(result.placeAbove).toBe(false);
        expect(result.top).toBe(146);
        expect(result.style).toContain('visibility:visible');
    });

    it('flips above when below is tight', () => {
        const result = computePopoverPlacement({
            slotRect: { top: 520, bottom: 560, left: 200, width: 40 },
            popRect: { width: 120, height: 100 },
            viewport: { width: 800, height: 600 }
        });
        expect(result.placeAbove).toBe(true);
        expect(result.top).toBe(520 - 6 - 100);
    });

    it('clamps horizontally to the viewport margin', () => {
        const result = computePopoverPlacement({
            slotRect: { top: 100, bottom: 140, left: 0, width: 20 },
            popRect: { width: 200, height: 40 },
            viewport: { width: 300, height: 600 },
            margin: 8
        });
        expect(result.left).toBe(8);
    });
});
