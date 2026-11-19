import { describe, expect, it } from 'vitest';
import type { Company } from '#lib/game/types.js';
import { computeRealizedWeeklyNetIncome, getCashStressLevel, getWeeksOfRunway } from '../cashStress';
import { minimalCompany, minimalMacro } from '#lib/game/ai/__tests__/aiTestHelpers.js';

/** ~$10k/day fixed costs → $70k/week, so cash/runway math is easy to reason about. */
function companyWithFixedCosts(overrides: Partial<Company> & { id: string }): Company {
    return minimalCompany({
        dailyCosts: {
            payroll: 8_000,
            aiServices: 0,
            infrastructure: 2_000,
            debtService: 0,
            rdSpend: 0,
            marketingSpend: 0,
            total: 10_000
        },
        dailyRevenue: 10_000,
        profitMargin: 0,
        cash: 1_000_000,
        ...overrides
    });
}

describe('getCashStressLevel', () => {
    const macro = minimalMacro();

    it('returns none when cash is plentiful and profit margin is positive', () => {
        const c = companyWithFixedCosts({ id: 'a', cash: 10_000_000, profitMargin: 0.1 });
        expect(getCashStressLevel(c, macro)).toBe('none');
    });

    it('returns critical when cash is negative regardless of other signals', () => {
        const c = companyWithFixedCosts({ id: 'a', cash: -1, profitMargin: 0.1 });
        expect(getCashStressLevel(c, macro)).toBe('critical');
    });

    it('returns critical when runway is below 4 weeks', () => {
        const c = companyWithFixedCosts({ id: 'a', cash: 70_000 * 3, profitMargin: 0 });
        expect(getCashStressLevel(c, macro)).toBe('critical');
    });

    it('returns severe when profit margin is negative and runway is below 12 weeks', () => {
        const c = companyWithFixedCosts({ id: 'a', cash: 70_000 * 10, profitMargin: -0.05 });
        expect(getCashStressLevel(c, macro)).toBe('severe');
    });

    it('returns mild when profit margin is negative but runway remains healthy', () => {
        const c = companyWithFixedCosts({ id: 'a', cash: 70_000 * 40, profitMargin: -0.05 });
        expect(getCashStressLevel(c, macro)).toBe('mild');
    });

    it('returns mild when runway drops below 26 weeks even with flat margin', () => {
        const c = companyWithFixedCosts({ id: 'a', cash: 70_000 * 20, profitMargin: 0 });
        expect(getCashStressLevel(c, macro)).toBe('mild');
    });
});

describe('computeRealizedWeeklyNetIncome', () => {
    it('returns zero when fixed costs exceed revenue (never negative)', () => {
        const c = companyWithFixedCosts({ id: 'a', dailyRevenue: 5_000 });
        expect(computeRealizedWeeklyNetIncome(c)).toBe(0);
    });

    it('returns weekly net after subtracting all fixed-cost lines plus taxes', () => {
        const c = minimalCompany({
            id: 'a',
            dailyRevenue: 20_000,
            dailyCosts: {
                payroll: 5_000,
                aiServices: 1_000,
                infrastructure: 1_000,
                debtService: 500,
                rdSpend: 0,
                marketingSpend: 0,
                taxes: 500,
                total: 8_000
            }
        });
        expect(computeRealizedWeeklyNetIncome(c)).toBe((20_000 - 5_000 - 1_000 - 1_000 - 500 - 500) * 7);
    });
});

describe('getWeeksOfRunway', () => {
    it('returns Infinity when there are no fixed costs', () => {
        const c = minimalCompany({ id: 'a', cash: 1_000_000 });
        expect(getWeeksOfRunway(c)).toBe(Number.POSITIVE_INFINITY);
    });

    it('returns 0 when cash is non-positive', () => {
        const c = companyWithFixedCosts({ id: 'a', cash: 0 });
        expect(getWeeksOfRunway(c)).toBe(0);
    });
});
