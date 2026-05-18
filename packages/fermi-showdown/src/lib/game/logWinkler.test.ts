import { describe, expect, it } from 'vitest';
import { logWinklerLoss } from './logWinkler';
import { INTERVAL_ALPHA, INTERVAL_MISS_MULTIPLIER } from './scoringSpec';

describe('logWinklerLoss', () => {
    it('hit: loss equals log-width only', () => {
        const low = 500;
        const high = 2000;
        const truth = 1000;
        const w = Math.log10(high) - Math.log10(low);
        expect(logWinklerLoss(low, high, truth)).toBeCloseTo(w, 10);
    });

    it('miss low: adds (2/α)(L − y)', () => {
        const low = 100;
        const high = 500;
        const truth = 50;
        const L = Math.log10(low);
        const H = Math.log10(high);
        const y = Math.log10(truth);
        const w = H - L;
        const expected = w + INTERVAL_MISS_MULTIPLIER * (L - y);
        expect(logWinklerLoss(low, high, truth)).toBeCloseTo(expected, 10);
        expect(INTERVAL_MISS_MULTIPLIER).toBe(20);
    });

    it('miss high: adds (2/α)(y − H)', () => {
        const low = 100;
        const high = 500;
        const truth = 1000;
        const L = Math.log10(low);
        const H = Math.log10(high);
        const y = Math.log10(truth);
        const w = H - L;
        const expected = w + INTERVAL_MISS_MULTIPLIER * (y - H);
        expect(logWinklerLoss(low, high, truth)).toBeCloseTo(expected, 10);
    });

    it('uses custom alpha', () => {
        const low = 100;
        const high = 500;
        const truth = 50;
        const alpha = 0.2;
        const L = Math.log10(low);
        const H = Math.log10(high);
        const y = Math.log10(truth);
        const w = H - L;
        const expected = w + (2 / alpha) * (L - y);
        expect(logWinklerLoss(low, high, truth, alpha)).toBeCloseTo(expected, 10);
    });

    it('returns null for invalid inputs', () => {
        expect(logWinklerLoss(0, 10, 5)).toBeNull();
        expect(logWinklerLoss(1, -1, 5)).toBeNull();
        expect(logWinklerLoss(10, 5, 7)).toBeNull();
        expect(logWinklerLoss(NaN, 10, 5)).toBeNull();
        expect(logWinklerLoss(1, 10, 5, 0)).toBeNull();
    });

    it('nested containing intervals: narrower loss ≤ wider loss', () => {
        const truth = 1000;
        const narrow = { low: 700, high: 1400 };
        const wide = { low: 100, high: 10_000 };
        const lossNarrow = logWinklerLoss(narrow.low, narrow.high, truth)!;
        const lossWide = logWinklerLoss(wide.low, wide.high, truth)!;
        expect(lossNarrow).toBeLessThan(lossWide);
    });

    it('default alpha is 0.1 (90% interval)', () => {
        expect(INTERVAL_ALPHA).toBe(0.1);
    });
});
