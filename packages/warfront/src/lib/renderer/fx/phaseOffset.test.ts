import { describe, expect, it } from 'vitest';
import { phaseOffset } from '#lib/renderer/fx/phaseOffset.js';

describe('phaseOffset', () => {
    it('is deterministic and in 0…2π', () => {
        const a = phaseOffset('unit-1');
        const b = phaseOffset('unit-1');
        expect(a).toBe(b);
        expect(a).toBeGreaterThanOrEqual(0);
        expect(a).toBeLessThan(Math.PI * 2);
        expect(phaseOffset('unit-2')).not.toBe(a);
    });
});
