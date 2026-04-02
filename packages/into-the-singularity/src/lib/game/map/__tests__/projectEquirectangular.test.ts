import { describe, expect, it } from 'vitest';
import { lonLatToXY } from '../projectEquirectangular';

describe('lonLatToXY', () => {
    it('maps corners of the world', () => {
        const w = 360;
        const h = 180;
        expect(lonLatToXY(-180, 90, w, h)).toEqual({ x: 0, y: 0 });
        expect(lonLatToXY(180, -90, w, h)).toEqual({ x: 360, y: 180 });
        expect(lonLatToXY(0, 0, w, h)).toEqual({ x: 180, y: 90 });
    });
});
