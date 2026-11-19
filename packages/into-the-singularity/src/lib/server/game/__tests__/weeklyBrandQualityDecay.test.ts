import { describe, expect, it } from 'vitest';
import type { Company } from '#lib/game/types.js';
import { getWeeklyBrandDecay, getWeeklyQualityDecay } from '#lib/game/weekly/brandQualityDecay.js';

function company(overrides: Partial<Company> = {}): Company {
    return {
        industry: 'ai_ml',
        productQuality: 50,
        brandStrength: 50,
        weeklyBudget: {
            marketingPercent: 0,
            engineeringPercent: 0,
            manufacturingPercent: 0,
            rdPercent: 0,
            investmentOrders: [],
            aiPayrollPercent: 0
        }
    } as unknown as Company;
}

describe('weeklyBrandQualityDecay', () => {
    it('brand decay decreases as marketing allocation increases', () => {
        const low = company();
        low.weeklyBudget.marketingPercent = 0;
        const high = company();
        high.weeklyBudget.marketingPercent = 100;
        expect(getWeeklyBrandDecay(low)).toBeGreaterThanOrEqual(getWeeklyBrandDecay(high));
    });

    it('returns positive brand decay when marketing is zero', () => {
        const c = company();
        c.weeklyBudget.marketingPercent = 0;
        expect(getWeeklyBrandDecay(c)).toBeGreaterThan(0);
    });

    it('quality decay decreases as eng+mfg allocations increase', () => {
        const low = company();
        low.weeklyBudget.engineeringPercent = 0;
        low.weeklyBudget.manufacturingPercent = 0;
        const high = company();
        high.weeklyBudget.engineeringPercent = 100;
        high.weeklyBudget.manufacturingPercent = 100;
        expect(getWeeklyQualityDecay(low)).toBeGreaterThanOrEqual(getWeeklyQualityDecay(high));
    });

    it('returns positive quality decay when eng+mfg sum is low', () => {
        const c = company();
        c.weeklyBudget.engineeringPercent = 0;
        c.weeklyBudget.manufacturingPercent = 0;
        expect(getWeeklyQualityDecay(c)).toBeGreaterThan(0);
    });
});
