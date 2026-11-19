import { describe, it, expect } from 'vitest';
import { calculateCorporateTaxes, getStatutoryBracketRate } from '#lib/game/company/formulas/tax.js';
import {
    CORPORATE_TAX_PROGRESSIVE_BRACKETS,
    getInflationAdjustedBracketThreshold
} from '#lib/game/constants/game/corporateTax.js';
import { makeCompany, makeMacro } from '#lib/game/company/testUtils/factories.js';

describe('calculateCorporateTaxes', () => {
    it('caps base fee at 3% of annual revenue and uses flat income tax when not progressive', () => {
        const company = makeCompany({ trailingAnnualRevenue: 1e6 });
        const macro = makeMacro({ corporateTaxPolicy: 'flat', corporateTaxRateFlat: 0.2 });
        const dailyRevenue = 10_000;
        const preTaxDailyCosts = 3000;
        const out = calculateCorporateTaxes(company, macro, dailyRevenue, preTaxDailyCosts);
        expect(out.dailyIncomeTax).toBeCloseTo((dailyRevenue - preTaxDailyCosts) * 0.2, 5);
        const maxAnnualFee = 1e6 * 0.03;
        expect(out.dailyBaseFee * 365).toBeLessThanOrEqual(maxAnnualFee + 1e-6);
    });

    it('when daily profit is positive but trailing annual profit estimate is non-positive, uses flat tax on daily profit', () => {
        const company = makeCompany({ trailingAnnualRevenue: 100_000 });
        const macroProg = makeMacro({ corporateTaxPolicy: 'progressive', corporateTaxRateFlat: 0.15 });
        const dailyRevenue = 10_000;
        const preTaxDailyCosts = 500;
        const profitBeforeTax = dailyRevenue - preTaxDailyCosts;
        const annualProfitEst = 100_000 - preTaxDailyCosts * 365;
        expect(annualProfitEst).toBeLessThan(0);
        expect(profitBeforeTax).toBeGreaterThan(0);

        const out = calculateCorporateTaxes(company, macroProg, dailyRevenue, preTaxDailyCosts);
        expect(out.dailyIncomeTax).toBeCloseTo(profitBeforeTax * 0.15, 5);
    });

    it('when loss before tax, base fee only and zero effective income rate', () => {
        const company = makeCompany({ trailingAnnualRevenue: 0 });
        const macro = makeMacro();
        const out = calculateCorporateTaxes(company, macro, 1000, 5000);
        expect(out.dailyIncomeTax).toBe(0);
        expect(out.totalDailyTax).toBe(out.dailyBaseFee);
        expect(out.effectiveRate).toBe(0);
    });

    it('when annual revenue is zero, base fee is zero', () => {
        const company = makeCompany({ trailingAnnualRevenue: 0 });
        const macro = makeMacro();
        const out = calculateCorporateTaxes(company, macro, 0, 0);
        expect(out.dailyBaseFee).toBe(0);
        expect(out.totalDailyTax).toBe(0);
    });
});

describe('getStatutoryBracketRate', () => {
    it('returns first bracket rate when profit is at first threshold', () => {
        const macro = makeMacro({ corporateTaxPolicy: 'progressive' });
        const threshold0 = getInflationAdjustedBracketThreshold(
            macro,
            CORPORATE_TAX_PROGRESSIVE_BRACKETS[0].thresholdReal
        );
        expect(getStatutoryBracketRate(threshold0, macro)).toBe(CORPORATE_TAX_PROGRESSIVE_BRACKETS[0].rate);
    });
});
