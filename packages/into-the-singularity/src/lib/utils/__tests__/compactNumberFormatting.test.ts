import { describe, it, expect } from 'vitest';
import {
    formatCompactNumber,
    formatCompactCurrency,
    getCompactNumberTooltip,
    getUsdFiatScaleTooltip,
    getCurrencyScaleTooltip
} from '../compactNumberFormatting';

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

    it('formats quadrillions with Qa suffix and 2 decimals', () => {
        expect(formatCompactNumber(1e15)).toBe('1.00Qa');
        expect(formatCompactNumber(2.5e15)).toBe('2.50Qa');
    });

    it('formats quintillions with Qi suffix and 2 decimals', () => {
        expect(formatCompactNumber(1e18)).toBe('1.00Qi');
        expect(formatCompactNumber(2.5e18)).toBe('2.50Qi');
        expect(formatCompactNumber(999e18)).toBe('999.00Qi');
    });

    it('formats sextillions with Sx suffix and 2 decimals', () => {
        expect(formatCompactNumber(1e21)).toBe('1.00Sx');
        expect(formatCompactNumber(2.5e21)).toBe('2.50Sx');
        expect(formatCompactNumber(999e21)).toBe('999.00Sx');
    });

    it('formats septillions with Sp suffix and 2 decimals', () => {
        expect(formatCompactNumber(1e24)).toBe('1.00Sp');
        expect(formatCompactNumber(3e24)).toBe('3.00Sp');
    });

    it('advances to octillion + higher short-scale suffixes', () => {
        expect(formatCompactNumber(1e27)).toBe('1.00O');
        expect(formatCompactNumber(1e30)).toBe('1.00No');
        expect(formatCompactNumber(1e33)).toBe('1.00De');
    });

    it('does not emit scientific notation for mantissas > 1e15 in a tier', () => {
        const formatted = formatCompactNumber(4.475e41);
        expect(formatted).not.toMatch(/e[+-]/i);
        expect(formatted).toBe('447.50Dd');
    });

    it('formats values in the next tier when they cross the boundary', () => {
        expect(formatCompactNumber(1234e9)).toBe('1.23T');
    });
});

describe('scale tooltips', () => {
    it('getCompactNumberTooltip is undefined below 1e6', () => {
        expect(getCompactNumberTooltip(999_999)).toBeUndefined();
        expect(getCompactNumberTooltip(1e6)).toBe('Million (10^6)');
        expect(getCompactNumberTooltip(1e15)).toBe('Quadrillion (10^15)');
        expect(getCompactNumberTooltip(1e24)).toBe('Septillion (10^24)');
        expect(getCompactNumberTooltip(1e27)).toBe('Octillion (10^27)');
    });

    it('getUsdFiatScaleTooltip includes thousands', () => {
        expect(getUsdFiatScaleTooltip(500)).toBeUndefined();
        expect(getUsdFiatScaleTooltip(5000)).toBe('Thousand (10^3)');
        expect(getUsdFiatScaleTooltip(1e6)).toBe('Million (10^6)');
    });

    it('getCurrencyScaleTooltip switches mode', () => {
        expect(getCurrencyScaleTooltip(5000, 'compact')).toBeUndefined();
        expect(getCurrencyScaleTooltip(5000, 'usdFiat')).toBe('Thousand (10^3)');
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
