import { describe, expect, it } from 'vitest';
import { toyHash } from './toyHash';

describe('toyHash', () => {
    it('is deterministic for the same inputs', () => {
        const first = toyHash(4, 'a', 1);
        const second = toyHash(4, 'a', 1);
        expect(first).toBe(second);
    });

    it('stays within bit width', () => {
        for (let trial = 0; trial < 50; trial++) {
            const value = toyHash(4, 'msg', trial);
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThan(16);
        }
    });

    it('changes when parts change', () => {
        expect(toyHash(8, 'left')).not.toBe(toyHash(8, 'right'));
    });
});
