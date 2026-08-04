import { describe, expect, it } from 'vitest';
import {
    createPathBreak,
    dist,
    distanceToPolylineSkippingNeck,
    isPathBreak,
    pointDistance,
    pointMidpoint,
    polylineLength,
    trimPolylineToLength,
    wrapPoint
} from './geometry';

describe('geometry', () => {
    it('computes polyline length', () => {
        expect(polylineLength([{ x: 0, y: 0 }, { x: 3, y: 4 }])).toBe(5);
    });

    it('ignores path breaks when measuring length', () => {
        const breakPt = createPathBreak();
        expect(
            polylineLength([
                { x: 0, y: 0 },
                { x: 5, y: 0 },
                breakPt,
                { x: 100, y: 0 },
                { x: 110, y: 0 }
            ])
        ).toBe(15);
    });

    it('trims polyline to target length', () => {
        const path = [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 20, y: 0 }
        ];
        trimPolylineToLength(path, 12);
        expect(polylineLength(path)).toBeCloseTo(12, 5);
        expect(path[0]).toEqual({ x: 0, y: 0 });
    });

    it('trims across path breaks without spanning the break', () => {
        const path = [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            createPathBreak(),
            { x: 90, y: 0 },
            { x: 100, y: 0 }
        ];
        trimPolylineToLength(path, 12);
        expect(polylineLength(path)).toBeCloseTo(12, 5);
        expect(path.some(p => p.x <= -1e8)).toBe(true);
    });

    it('wraps points toroidally', () => {
        expect(wrapPoint({ x: -1, y: 5 }, 10, 10)).toEqual({ x: 9, y: 5 });
        expect(wrapPoint({ x: 12, y: -2 }, 10, 10)).toEqual({ x: 2, y: 8 });
    });

    it('skips neck distance when measuring self body', () => {
        const path = [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 10, y: 10 }
        ];
        // Point on first segment near head should be ignored when skip=8
        const d = distanceToPolylineSkippingNeck({ x: 2, y: 0 }, path, 8);
        expect(d).toBeGreaterThan(1);
        expect(dist(path[0]!, path[1]!)).toBe(10);
    });

    it('measures toroidal distance to a body across the seam', () => {
        const path = [
            { x: 5, y: 50 },
            { x: 20, y: 50 }
        ];
        const d = distanceToPolylineSkippingNeck(
            { x: 195, y: 50 },
            path,
            0,
            { wrapWidth: 200, wrapHeight: 100 }
        );
        expect(d).toBeLessThan(15);
    });

    it('path breaks survive JSON round-trip', () => {
        const path = [{ x: 1, y: 2 }, createPathBreak(), { x: 3, y: 4 }];
        const restored = JSON.parse(JSON.stringify(path)) as typeof path;
        expect(isPathBreak(restored[1]!)).toBe(true);
        expect(polylineLength(restored)).toBe(0);
    });

    it('pointDistance uses toroidal metric when wrap is on', () => {
        expect(pointDistance({ x: 1, y: 0 }, { x: 9, y: 0 }, false, 10, 10)).toBe(8);
        expect(pointDistance({ x: 1, y: 0 }, { x: 9, y: 0 }, true, 10, 10)).toBe(2);
    });

    it('pointMidpoint wraps across the seam', () => {
        const mid = pointMidpoint({ x: 1, y: 5 }, { x: 9, y: 5 }, true, 10, 10);
        expect(mid.x).toBeCloseTo(0, 5);
        expect(mid.y).toBeCloseTo(5, 5);
    });
});
