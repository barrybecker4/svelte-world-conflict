import { describe, expect, it } from 'vitest';
import { positionPortraitPreview } from './portraitPreviewPosition';

const preview = { width: 260, height: 500 };
const viewport = { height: 800 };

describe('positionPortraitPreview', () => {
    it('places preview to the left of the anchor, vertically centered when room allows', () => {
        const tallViewport = { height: 2000 };
        const pos = positionPortraitPreview(
            { left: 400, top: 800, height: 40 },
            preview,
            tallViewport
        );
        expect(pos.left).toBe(400 - 260 - 8);
        // centered on anchor center (800 + 20), minus half of preview height
        expect(pos.top).toBe(800 + 20 - 250);
    });

    it('clamps left to gap when the anchor is near the left edge', () => {
        const pos = positionPortraitPreview(
            { left: 10, top: 400, height: 40 },
            preview,
            viewport
        );
        expect(pos.left).toBe(8);
    });

    it('clamps top to the bottom of the viewport when anchor is low', () => {
        const pos = positionPortraitPreview(
            { left: 400, top: 700, height: 40 },
            preview,
            viewport
        );
        expect(pos.top).toBe(800 - 500 - 8);
    });

    it('clamps top to the top gap when anchor is at the very top', () => {
        const pos = positionPortraitPreview(
            { left: 400, top: 0, height: 40 },
            preview,
            viewport
        );
        expect(pos.top).toBe(8);
    });
});
