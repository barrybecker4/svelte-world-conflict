import { describe, it, expect } from 'vitest';
import {
    isSharePriceInDangerZone,
    shouldEmitSharePriceWarningCrossing,
    getSharePriceWarningDescription,
    SHARE_PRICE_WARNING_COOLDOWN_MS
} from '../sharePriceWarnings';

describe('sharePriceWarnings', () => {
    describe('isSharePriceInDangerZone', () => {
        it('returns true when fiat share price below 1', () => {
            expect(isSharePriceInDangerZone(0.5, 10, false)).toBe(true);
            expect(isSharePriceInDangerZone(1, 10, false)).toBe(false);
        });
        it('returns true when BTC share price below baseline ratio (40%)', () => {
            const baseline = 100;
            expect(isSharePriceInDangerZone(39, baseline, true)).toBe(true);
            expect(isSharePriceInDangerZone(40, baseline, true)).toBe(false);
            expect(isSharePriceInDangerZone(0, baseline, true)).toBe(true);
        });
        it('returns false when baseline is 0 under Bitcoin standard', () => {
            expect(isSharePriceInDangerZone(1, 0, true)).toBe(false);
        });
    });

    describe('shouldEmitSharePriceWarningCrossing', () => {
        it('returns true when fiat crosses below 1', () => {
            expect(shouldEmitSharePriceWarningCrossing(1.5, 0.98, 10, false)).toBe(true);
            expect(shouldEmitSharePriceWarningCrossing(0.5, 0.4, 10, false)).toBe(false);
        });
        it('returns true when BTC crosses below baseline ratio (40%)', () => {
            const baseline = 100;
            expect(shouldEmitSharePriceWarningCrossing(50, 39, baseline, true)).toBe(true);
            expect(shouldEmitSharePriceWarningCrossing(39, 38, baseline, true)).toBe(false);
        });
    });

    describe('getSharePriceWarningDescription', () => {
        it('includes company name and share price for fiat', () => {
            const desc = getSharePriceWarningDescription('Acme', 0.5, false);
            expect(desc).toContain('Acme');
            expect(desc).toContain('$0.5000');
        });
        it('includes company name and BTC share price for Bitcoin standard', () => {
            const desc = getSharePriceWarningDescription('Acme', 0.00001, true);
            expect(desc).toContain('Acme');
            expect(desc).toContain('0.000010 BTC/share');
        });
    });

    it('SHARE_PRICE_WARNING_COOLDOWN_MS is 180 days in ms', () => {
        const oneEightyDaysMs = 180 * 24 * 60 * 60 * 1000;
        expect(SHARE_PRICE_WARNING_COOLDOWN_MS).toBe(oneEightyDaysMs);
    });
});
