import { describe, it, expect } from 'vitest';
import { formatCompactNumber, formatCompactCurrency } from '../compactNumberFormatting';

describe('formatCompactNumber', () => {
    it('returns "0" for null, undefined, NaN, or negative', () => {
        expect(formatCompactNumber(null)).toBe('0');
        expect(formatCompactNumber(undefined)).toBe('0');
        expect(formatCompactNumber(NaN)).toBe('0');
        expect(formatCompactNumber(-1)).toBe('0');
    });

    it('formats values below 1000 as plain number', () => {
        expect(formatCompactNumber(0)).toBe('0');
        expect(formatCompactNumber(1)).toBe('1');
        expect(formatCompactNumber(999)).toBe('999');
    });

    it('formats 1000 to under 1e6 with comma separators', () => {
        expect(formatCompactNumber(1000)).toBe('1,000');
        expect(formatCompactNumber(999999)).toBe('999,999');
    });

    it('formats millions with M suffix and 2 decimals', () => {
        expect(formatCompactNumber(1e6)).toBe('1.00M');
        expect(formatCompactNumber(4.879e6)).toBe('4.88M');
        expect(formatCompactNumber(123.456e6)).toBe('123.46M');
    });

    it('formats billions with B suffix and 2 decimals', () => {
        expect(formatCompactNumber(1e9)).toBe('1.00B');
        expect(formatCompactNumber(4.879866877e9)).toBe('4.88B');
        expect(formatCompactNumber(576.483341825e9)).toBe('576.48B');
    });

    it('formats trillions with T suffix and 2 decimals', () => {
        expect(formatCompactNumber(1e12)).toBe('1.00T');
        expect(formatCompactNumber(100.5e12)).toBe('100.50T');
    });

    it('formats quadrillions with Q suffix and 2 decimals', () => {
        expect(formatCompactNumber(1e15)).toBe('1.00Q');
        expect(formatCompactNumber(2.5e15)).toBe('2.50Q');
    });

    it('formats pentillions with P suffix and 2 decimals', () => {
        expect(formatCompactNumber(1e18)).toBe('1.00P');
        expect(formatCompactNumber(2.5e18)).toBe('2.50P');
        expect(formatCompactNumber(999e18)).toBe('999.00P');
    });

    it('formats sextillions with S suffix and 2 decimals', () => {
        expect(formatCompactNumber(1e21)).toBe('1.00S');
        expect(formatCompactNumber(2.5e21)).toBe('2.50S');
        expect(formatCompactNumber(1000e21)).toBe('1,000S');
    });

    it('formats values in the next tier when they cross the boundary', () => {
        expect(formatCompactNumber(1234e9)).toBe('1.23T');
    });
});

describe('formatCompactCurrency', () => {
    it('returns "$0" for null, undefined, NaN', () => {
        expect(formatCompactCurrency(null)).toBe('$0');
        expect(formatCompactCurrency(undefined)).toBe('$0');
        expect(formatCompactCurrency(NaN)).toBe('$0');
    });

    it('returns "$0" for zero', () => {
        expect(formatCompactCurrency(0)).toBe('$0');
    });

    it('prefixes compact number with $', () => {
        expect(formatCompactCurrency(500)).toBe('$500');
        expect(formatCompactCurrency(1e9)).toBe('$1.00B');
        expect(formatCompactCurrency(576.483341825e9)).toBe('$576.48B');
    });
});
