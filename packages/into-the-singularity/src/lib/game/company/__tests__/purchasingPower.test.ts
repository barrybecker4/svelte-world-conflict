import { describe, it, expect } from 'vitest';
import type { MacroState } from '#lib/game/types.js';
import type { Company } from '#lib/game/types.js';
import { getDayOfYear } from '#lib/game/utils/dateUtils.js';
import {
    getPurchasingPowerMultiplier,
    getBaselineSharePriceForWarning,
    getDeflationAdjustedBaselineSharePriceForWarning,
    getPurchasingPowerTooltipSentence,
    getSharePriceTooltipCoreExplanation,
    getSharePriceMonetaryTooltipSupplement
} from '#lib/game/company/purchasingPower.js';

function makeCompany(overrides: Partial<Company> = {}): Company {
    return {
        id: 'c1',
        name: 'Test',
        status: 'active',
        valuation: 1e6,
        valuationAtStartOfYear: 1e6,
        sharesOutstanding: 1e5,
        sharePrice: 10,
        ...overrides
    } as Company;
}

function makeMacro(
    overrides: Partial<{
        monetaryStandard: 'fiat' | 'bitcoin' | 'transitional';
        cumulativeInflation: number;
        btcDeflationRate: number;
        yearsOnBtcStandard: number;
        bitcoinStandardTransitionDate: Date | string | null;
    }> = {}
): MacroState {
    return {
        monetaryStandard: 'fiat',
        cumulativeInflation: 0,
        btcDeflationRate: 0,
        yearsOnBtcStandard: 0,
        ...overrides
    } as MacroState;
}

describe('getPurchasingPowerMultiplier', () => {
    it('returns 1 for fiat with zero inflation', () => {
        const macro = makeMacro({ monetaryStandard: 'fiat', cumulativeInflation: 0 });
        expect(getPurchasingPowerMultiplier(macro)).toBe(1);
    });

    it('increases with cumulative inflation under fiat', () => {
        const base = makeMacro({ monetaryStandard: 'fiat', cumulativeInflation: 0 });
        const inflated = makeMacro({ monetaryStandard: 'fiat', cumulativeInflation: 0.5 });
        expect(getPurchasingPowerMultiplier(inflated)).toBe(1.5);
        expect(getPurchasingPowerMultiplier(inflated)).toBeGreaterThan(getPurchasingPowerMultiplier(base));
    });

    it('increases with cumulative inflation under transitional', () => {
        const base = makeMacro({ monetaryStandard: 'transitional', cumulativeInflation: 0 });
        const inflated = makeMacro({ monetaryStandard: 'transitional', cumulativeInflation: 0.5 });
        expect(getPurchasingPowerMultiplier(inflated)).toBe(1.5);
    });

    it('decreases with BTC deflation over time', () => {
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            btcDeflationRate: 0.1,
            yearsOnBtcStandard: 5
        });
        const mult = getPurchasingPowerMultiplier(macro);
        expect(mult).toBeCloseTo(Math.pow(0.9, 5), 10);
        expect(mult).toBeLessThan(1);
    });
});

describe('getDeflationAdjustedBaselineSharePriceForWarning', () => {
    it('returns same as baseline under fiat', () => {
        const company = makeCompany();
        const macro = makeMacro({ monetaryStandard: 'fiat' });
        const date = new Date(2030, 5, 15);
        const baseline = getBaselineSharePriceForWarning(company, macro, date);
        const adjusted = getDeflationAdjustedBaselineSharePriceForWarning(company, macro, date);
        expect(adjusted).toBe(baseline);
    });

    it('returns same as baseline under bitcoin with zero deflation', () => {
        const company = makeCompany();
        const macro = makeMacro({ monetaryStandard: 'bitcoin', btcDeflationRate: 0 });
        const date = new Date(2030, 5, 15);
        const baseline = getBaselineSharePriceForWarning(company, macro, date);
        const adjusted = getDeflationAdjustedBaselineSharePriceForWarning(company, macro, date);
        expect(adjusted).toBe(baseline);
    });

    it('scales down baseline by year-to-date deflation under bitcoin', () => {
        const company = makeCompany({ valuationAtStartOfYear: 1e6, sharesOutstanding: 100_000 });
        const macro = makeMacro({ monetaryStandard: 'bitcoin', btcDeflationRate: 0.1 });
        const startOfYear = new Date(2030, 0, 1);
        const midYear = new Date(2030, 5, 30);
        const baseline = getBaselineSharePriceForWarning(company, macro, startOfYear);
        const adjustedMidYear = getDeflationAdjustedBaselineSharePriceForWarning(company, macro, midYear);
        const dayOfYear = getDayOfYear(midYear);
        const fractionOfYear = (dayOfYear - 1) / 365;
        const expected = baseline * Math.pow(0.9, fractionOfYear);
        expect(adjustedMidYear).toBeCloseTo(expected, 10);
        expect(adjustedMidYear).toBeLessThan(baseline);
    });
});

describe('getPurchasingPowerTooltipSentence', () => {
    it('describes fiat inflation scaling', () => {
        const macro = makeMacro({ monetaryStandard: 'fiat', cumulativeInflation: 0.25 });
        const s = getPurchasingPowerTooltipSentence(macro);
        expect(s).toContain('Fiat');
        expect(s).toContain('×1.25');
        expect(s).toContain('+25.0%');
    });

    it('describes transitional like fiat multiplier', () => {
        const macro = makeMacro({ monetaryStandard: 'transitional', cumulativeInflation: 0.1 });
        const s = getPurchasingPowerTooltipSentence(macro);
        expect(s).toContain('Transitional');
        expect(s).toContain('×1.10');
    });

    it('describes bitcoin deflation scaling', () => {
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            btcDeflationRate: 0.05,
            yearsOnBtcStandard: 3
        });
        const s = getPurchasingPowerTooltipSentence(macro);
        expect(s).toContain('Bitcoin standard');
        expect(s).toContain('3 full years');
        expect(s).toContain('5.0%');
    });
});

describe('getSharePriceTooltipCoreExplanation', () => {
    it('includes outstanding share count', () => {
        const c = makeCompany({ sharesOutstanding: 50_000 });
        const s = getSharePriceTooltipCoreExplanation(c, makeMacro({ monetaryStandard: 'fiat' }));
        expect(s).toContain('50,000');
        expect(s).not.toContain('BTC');
    });

    it('notes BTC numeraire under bitcoin standard', () => {
        const c = makeCompany();
        const s = getSharePriceTooltipCoreExplanation(c, makeMacro({ monetaryStandard: 'bitcoin' }));
        expect(s).toContain('Denominated in BTC');
    });
});

describe('getSharePriceMonetaryTooltipSupplement', () => {
    it('returns empty when not on bitcoin standard', () => {
        const c = makeCompany({ sharePriceAtBtcTransition: 0.5 });
        const macro = makeMacro({ monetaryStandard: 'fiat' });
        expect(getSharePriceMonetaryTooltipSupplement(c, macro, new Date(2030, 6, 1), p => p.toFixed(4))).toBe('');
    });

    it('includes transition year and rebased price when set', () => {
        const c = makeCompany({
            sharePriceAtBtcTransition: 0.001,
            valuationAtStartOfYear: 100,
            sharesOutstanding: 100_000
        });
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            btcDeflationRate: 0.02,
            yearsOnBtcStandard: 2,
            bitcoinStandardTransitionDate: new Date(2031, 3, 15)
        });
        const s = getSharePriceMonetaryTooltipSupplement(c, macro, new Date(2032, 6, 1), p => p.toFixed(6));
        expect(s).toContain('2031');
        expect(s).toContain('0.001000');
        expect(s).toContain('40%');
        expect(s).toContain('warning threshold');
    });
});
