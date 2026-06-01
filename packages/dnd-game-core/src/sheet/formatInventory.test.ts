import { describe, expect, it } from 'vitest';
import { formatItemLine } from './formatInventory';

describe('formatItemLine', () => {
    it('returns name only when quantity is 1 or omitted', () => {
        expect(formatItemLine({ name: 'Torch' })).toBe('Torch');
        expect(formatItemLine({ name: 'Rope', quantity: 1 })).toBe('Rope');
    });

    it('includes quantity when greater than 1', () => {
        expect(formatItemLine({ name: 'Arrow', quantity: 20 })).toBe('Arrow ×20');
    });
});
