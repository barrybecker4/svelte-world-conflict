import { describe, expect, it } from 'vitest';
import {
    toroidalDelta1D,
    unwrapBeamEndpoint,
    unwrapNearReference,
    wrapCoordinate,
    wrapPosition,
    wrappedDelta
} from '$lib/game/simulation/toroidal';

describe('toroidal', () => {
    it('wraps coordinates', () => {
        expect(wrapCoordinate(6100, 6000)).toBe(100);
        expect(wrapCoordinate(-10, 6000)).toBe(5990);
    });

    it('wraps positions', () => {
        expect(wrapPosition(6100, -5, 6000, 5000)).toEqual({ x: 100, y: 4995 });
    });

    it('uses shortest wrapped delta', () => {
        const { dx, dist } = wrappedDelta(100, 100, 5900, 100, 6000, 5000);
        expect(dx).toBe(-200);
        expect(dist).toBe(200);
    });

    it('computes toroidal delta across multiple wraps', () => {
        expect(toroidalDelta1D(12000, 3000, 6000)).toBe(-3000);
        expect(toroidalDelta1D(5599, 1, 6000)).toBe(402);
    });

    it('unwraps near reference for seamless edge crossing', () => {
        expect(unwrapNearReference(1, 100, 5599, 100, 6000, 5000)).toEqual({ x: 6001, y: 100 });
        expect(unwrapNearReference(5999, 100, 5601, 100, 6000, 5000)).toEqual({ x: 5999, y: 100 });
    });

    it('unwraps beam endpoints across the seam', () => {
        const end = unwrapBeamEndpoint(5990, 100, 6010, 100, 6000, 5000);
        expect(end).toEqual({ endX: 6010, endY: 100 });
    });
});
