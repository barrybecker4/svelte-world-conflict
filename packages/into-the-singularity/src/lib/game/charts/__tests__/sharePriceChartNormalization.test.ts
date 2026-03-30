import { describe, expect, it } from 'vitest';
import {
    getStartOfYearSharePrice,
    getValidPositiveNumber,
    normalizeHistoricalSharePrice
} from '../sharePriceChartNormalization';

describe('getValidPositiveNumber', () => {
    it('returns finite values greater than zero', () => {
        expect(getValidPositiveNumber(1.5)).toBe(1.5);
    });

    it('returns null for non-positive or non-finite', () => {
        expect(getValidPositiveNumber(0)).toBeNull();
        expect(getValidPositiveNumber(-1)).toBeNull();
        expect(getValidPositiveNumber(NaN)).toBeNull();
    });
});

describe('getStartOfYearSharePrice', () => {
    it('divides valuation by shares when both valid', () => {
        expect(getStartOfYearSharePrice(200, 10)).toBe(20);
    });

    it('returns null when shares or valuation invalid', () => {
        expect(getStartOfYearSharePrice(200, 0)).toBeNull();
        expect(getStartOfYearSharePrice(0, 10)).toBeNull();
    });
});

describe('normalizeHistoricalSharePrice', () => {
    const transition = new Date('2030-02-01T00:00:00.000Z');
    const rate = 0.00002;

    it('returns null when price is not positive', () => {
        expect(
            normalizeHistoricalSharePrice(0, new Date('2030-01-01T00:00:00.000Z'), rate, transition.toISOString())
        ).toBeNull();
    });

    it('returns raw price when transition metadata incomplete (no rate)', () => {
        const d = new Date('2030-01-01T00:00:00.000Z');
        expect(normalizeHistoricalSharePrice(100, d, undefined, transition.toISOString())).toBe(100);
    });

    it('returns raw price when transition metadata incomplete (no date)', () => {
        const d = new Date('2030-01-01T00:00:00.000Z');
        expect(normalizeHistoricalSharePrice(100, d, rate, null)).toBe(100);
    });

    it('scales pre-transition USD by btc-per-dollar', () => {
        const pre = new Date('2030-01-15T00:00:00.000Z');
        expect(normalizeHistoricalSharePrice(100, pre, rate, transition.toISOString())).toBe(100 * rate);
    });

    it('leaves post-transition prices unscaled', () => {
        const post = new Date('2030-03-01T00:00:00.000Z');
        expect(normalizeHistoricalSharePrice(200, post, rate, transition.toISOString())).toBe(200);
    });
});
