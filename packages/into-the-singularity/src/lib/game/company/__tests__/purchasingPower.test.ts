import { describe, it, expect } from 'vitest';
import type { MacroState } from '$lib/game/types';
import type { Company } from '$lib/game/types';
import { getDayOfYear } from '$lib/game/utils/dateUtils';
import {
    getPurchasingPowerMultiplier,
    getBaselineSharePriceForWarning,
    getDeflationAdjustedBaselineSharePriceForWarning
} from '$lib/game/company/purchasingPower';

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
