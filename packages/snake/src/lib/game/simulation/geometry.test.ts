import { describe, expect, it } from 'vitest';
import {
    dist,
    polylineLength,
    trimPolylineToLength,
    wrapPoint,
    distanceToPolylineSkippingNeck
} from './geometry';

describe('geometry', () => {
    it('computes polyline length', () => {
        expect(polylineLength([{ x: 0, y: 0 }, { x: 3, y: 4 }])).toBe(5);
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
});
