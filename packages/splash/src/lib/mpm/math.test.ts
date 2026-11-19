import { describe, expect, it } from 'vitest';
import { clampJ, taitPressure } from '#lib/mpm/math.js';

describe('taitPressure', () => {
    it('is zero at J=1', () => {
        expect(taitPressure(1, 80, 7)).toBeCloseTo(0, 10);
    });

    it('is positive when compressed (J<1)', () => {
        expect(taitPressure(0.8, 80, 7)).toBeGreaterThan(0);
    });

    it('is negative when expanded (J>1)', () => {
        expect(taitPressure(1.2, 80, 7)).toBeLessThan(0);
    });
});

describe('clampJ', () => {
    it('clamps to [minJ, maxJ]', () => {
        expect(clampJ(0.5, 0.7, 1.3)).toBe(0.7);
        expect(clampJ(1.5, 0.7, 1.3)).toBe(1.3);
        expect(clampJ(1.0, 0.7, 1.3)).toBe(1.0);
    });
});
