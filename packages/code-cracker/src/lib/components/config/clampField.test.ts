import { describe, expect, it } from 'vitest';
import { clampFieldValue } from './clampField';

describe('clampFieldValue', () => {
    it('keeps in-range values without a note', () => {
        expect(clampFieldValue(5, 0, 10)).toEqual({ value: 5, note: null });
    });

    it('clamps values above the max and explains why', () => {
        expect(clampFieldValue(20, 0, 10)).toEqual({ value: 10, note: 'Maximum is 10. Set to 10.' });
    });

    it('clamps values below the min', () => {
        expect(clampFieldValue(-3, 0, 10)).toEqual({ value: 0, note: 'Minimum is 0. Set to 0.' });
    });

    it('rounds fractional values', () => {
        expect(clampFieldValue(2.6, 0, 10)).toEqual({ value: 3, note: 'Whole numbers only. Set to 3.' });
    });

    it('falls back to the min for an empty field', () => {
        expect(clampFieldValue(null, 1, 10).value).toBe(1);
        expect(clampFieldValue(undefined, 1, 10).note).toMatch(/Enter a number/);
    });
});
