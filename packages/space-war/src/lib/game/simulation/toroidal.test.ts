import { describe, expect, it } from 'vitest';
import { wrapCoordinate, wrapPosition, wrappedDelta } from '$lib/game/simulation/toroidal';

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
});
