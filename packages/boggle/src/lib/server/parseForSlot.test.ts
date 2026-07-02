import { describe, it, expect } from 'vitest';
import { parseForSlotParam } from './parseForSlot';

describe('parseForSlotParam', () => {
    it('returns null for missing values', () => {
        expect(parseForSlotParam(null)).toBeNull();
        expect(parseForSlotParam('')).toBeNull();
    });

    it('parses finite slot numbers', () => {
        expect(parseForSlotParam('0')).toBe(0);
        expect(parseForSlotParam('2')).toBe(2);
    });

    it('rejects non-numeric values', () => {
        expect(parseForSlotParam('abc')).toBeNull();
        expect(parseForSlotParam('NaN')).toBeNull();
    });
});
