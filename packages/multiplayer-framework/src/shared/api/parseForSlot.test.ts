import { describe, expect, it } from 'vitest';
import { parseForSlotParam } from './parseForSlot';

describe('parseForSlotParam', () => {
    it('returns null for empty values', () => {
        expect(parseForSlotParam(null)).toBeNull();
        expect(parseForSlotParam('')).toBeNull();
    });

    it('parses numeric slots', () => {
        expect(parseForSlotParam('2')).toBe(2);
    });

    it('returns null for invalid numbers', () => {
        expect(parseForSlotParam('x')).toBeNull();
    });
});
