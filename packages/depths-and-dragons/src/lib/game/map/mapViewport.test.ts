import { describe, expect, it } from 'vitest';
import {
    computeFitScale,
    computeMapViewportTransform,
    displayedMapAspectRatio,
    screenToTileCoords
} from './mapViewport';

describe('computeMapViewportTransform', () => {
    it('centers content within the viewport at scale 1 with no pan', () => {
        const t = computeMapViewportTransform(400, 300, 200, 100, 1, 0, 0);
        expect(t.offsetX).toBe(100);
        expect(t.offsetY).toBe(100);
        expect(t.scale).toBe(1);
    });

    it('applies pan offsets to the centered origin', () => {
        const t = computeMapViewportTransform(400, 300, 200, 100, 1, 50, -25);
        expect(t.offsetX).toBe(150);
        expect(t.offsetY).toBe(75);
    });

    it('scales content symmetrically around the viewport center', () => {
        const t = computeMapViewportTransform(400, 400, 100, 100, 2, 0, 0);
        // Content becomes 200×200, so offset = (400 - 200) / 2 = 100
        expect(t.offsetX).toBe(100);
        expect(t.offsetY).toBe(100);
    });
});

describe('displayedMapAspectRatio', () => {
    it('uses content aspect when content is wider than the cap', () => {
        expect(displayedMapAspectRatio(400, 200, 1)).toBe(2);
    });

    it('caps very tall content at the minimum aspect ratio (square by default)', () => {
        expect(displayedMapAspectRatio(200, 800, 1)).toBe(1);
    });

    it('respects a non-default minimum aspect ratio', () => {
        expect(displayedMapAspectRatio(200, 800, 4 / 3)).toBe(4 / 3);
    });

    it('falls back to the minimum aspect when content has zero size', () => {
        expect(displayedMapAspectRatio(0, 100, 1.2)).toBe(1.2);
        expect(displayedMapAspectRatio(100, 0, 1.2)).toBe(1.2);
    });
});

describe('computeFitScale', () => {
    it('shrinks oversized content to fit', () => {
        expect(computeFitScale(400, 400, 800, 200)).toBeCloseTo(0.5);
        expect(computeFitScale(400, 400, 200, 800)).toBeCloseTo(0.5);
    });

    it('enlarges undersized content to fill the viewport', () => {
        expect(computeFitScale(400, 400, 100, 100)).toBeCloseTo(4);
    });

    it('returns 1 when any dimension is zero', () => {
        expect(computeFitScale(0, 400, 100, 100)).toBe(1);
        expect(computeFitScale(400, 0, 100, 100)).toBe(1);
        expect(computeFitScale(400, 400, 0, 100)).toBe(1);
        expect(computeFitScale(400, 400, 100, 0)).toBe(1);
    });

    it('chooses the more constraining axis', () => {
        // Wide viewport, tall content → height is the constraint
        expect(computeFitScale(800, 200, 100, 100)).toBeCloseTo(2);
    });
});

describe('screenToTileCoords (regression)', () => {
    it('converts a click at the viewport center to the content center', () => {
        const viewport = computeMapViewportTransform(400, 300, 200, 100, 1, 0, 0);
        const { tx, ty } = screenToTileCoords(
            200,
            150,
            { left: 0, top: 0 } as DOMRect,
            viewport,
            10,
            0,
            0
        );
        expect(tx).toBeCloseTo(10);
        expect(ty).toBeCloseTo(5);
    });
});
