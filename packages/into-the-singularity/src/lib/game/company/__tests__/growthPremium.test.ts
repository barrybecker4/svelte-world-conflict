import { describe, it, expect } from 'vitest';
import { growthPremiumFromRevenueGrowthRate } from '#lib/game/company/formulas/growthPremium.js';

describe('growthPremiumFromRevenueGrowthRate', () => {
    it('is 1 at zero growth', () => {
        expect(growthPremiumFromRevenueGrowthRate(0)).toBe(1);
    });

    it('clamps to floor and ceiling', () => {
        expect(growthPremiumFromRevenueGrowthRate(-1)).toBe(0.5);
        expect(growthPremiumFromRevenueGrowthRate(2)).toBe(3);
    });
});
