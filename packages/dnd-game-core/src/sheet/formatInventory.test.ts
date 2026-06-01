import { describe, expect, it } from 'vitest';
import { formatItemLine } from './formatInventory';

describe('formatItemLine', () => {
    it('returns name only when quantity is 1 or omitted', () => {
        expect(formatItemLine({ id: 'torch', name: 'Torch' })).toBe('Torch');
        expect(formatItemLine({ id: 'rope', name: 'Rope', quantity: 1 })).toBe('Rope');
    });

    it('includes quantity when greater than 1', () => {
        expect(formatItemLine({ id: 'arrow', name: 'Arrow', quantity: 20 })).toBe('Arrow ×20');
    });
});
