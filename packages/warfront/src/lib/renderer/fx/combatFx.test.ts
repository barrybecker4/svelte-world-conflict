import { describe, expect, it } from 'vitest';
import { explosionStackMul } from '#lib/renderer/fx/combatFx.js';

describe('explosionStackMul', () => {
    it('keeps single blasts at full strength', () => {
        expect(explosionStackMul(0)).toBe(1);
        expect(explosionStackMul(1)).toBe(1);
    });

    it('softens dense barrages without going below the floor', () => {
        expect(explosionStackMul(2)).toBeLessThan(1);
        expect(explosionStackMul(8)).toBeLessThan(explosionStackMul(3));
        expect(explosionStackMul(40)).toBe(0.35);
    });
});
