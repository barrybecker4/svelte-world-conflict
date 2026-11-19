import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Industry } from '#lib/game/types.js';
import {
    getAnnualRevenue,
    getEffectiveHumanSalary,
    calculateDailyCosts,
    calculateDailyRevenue,
    calculateValuation,
    suggestedLicenseValue,
    suggestedPatentLicenseValue,
    suggestedBusinessUnitValue
} from '#lib/game/company/formulas.js';
import { calculateAnnualRevenue, getMonetaryStandardRevenueMultiplier } from '#lib/game/company/formulas/revenue.js';
import { getEffectiveGlobalGdpBtc } from '#lib/game/company/market/tam.js';
import { makeCompany, makeMacro } from '#lib/game/company/testUtils/factories.js';
import { getPatentsForIndustry } from '#lib/game/patents/patents.js';

describe('getAnnualRevenue', () => {
    it('returns 0 when the TAM model and trailing are both zero', () => {
        const macro = makeMacro();
        const company = makeCompany({
            industry: 'ai_ml',
            marketShare: 0,
            trailingAnnualRevenue: 0,
            dailyRevenue: 0
        });
        expect(calculateAnnualRevenue(company, macro)).toBe(0);
        expect(getAnnualRevenue(company, macro)).toBe(0);
    });

    it('is the max of trailing and the TAM + floor model', () => {
        const macro = makeMacro();
        const company = makeCompany({
            industry: 'ai_ml',
            trailingAnnualRevenue: 10_000_000,
            dailyRevenue: 1
        });
        const fromModel = calculateAnnualRevenue(company, macro);
        expect(getAnnualRevenue(company, macro)).toBe(Math.max(10_000_000, fromModel));
    });

    it('uses the model when trailing is 0 (matches calculateAnnualRevenue, not daily*365 alone)', () => {
        const macro = makeMacro();
        const company = makeCompany({
            industry: 'ai_ml',
            trailingAnnualRevenue: 0,
            dailyRevenue: 1000
        });
        expect(getAnnualRevenue(company, macro)).toBe(calculateAnnualRevenue(company, macro));
    });
});

describe('calculateDailyRevenue', () => {
    beforeEach(() => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('returns 0 when total headcount is 0', () => {
        const company = makeCompany({
            industry: 'ai_ml',
            humanEmployees: 0,
            aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 }
        });
        const macro = makeMacro();
        expect(calculateDailyRevenue(company, macro)).toBe(0);
    });

    it('increases when headcount increases (same market share and macro)', () => {
        const macro = makeMacro();
        const small = makeCompany({ industry: 'ai_ml', humanEmployees: 20, marketShare: 5 });
        const large = makeCompany({ industry: 'ai_ml', humanEmployees: 80, marketShare: 5 });
        const revSmall = calculateDailyRevenue(small, macro);
        const revLarge = calculateDailyRevenue(large, macro);
        expect(revLarge).toBeGreaterThan(revSmall);
    });

    it('higher effective headcount from AI in later years yields higher revenue', () => {
        const earlyMacro = makeMacro({ yearsElapsed: 0 });
        const lateMacro = makeMacro({ yearsElapsed: 16 });
        const humanOnly = makeCompany({
            industry: 'ai_ml',
            humanEmployees: 50,
            aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
            marketShare: 5
        });
        const aiHeavy = makeCompany({
            industry: 'ai_ml',
            humanEmployees: 10,
            aiEmployees: { assistants: 0, workers: 40, managers: 0, executives: 0 },
            marketShare: 5
        });
        const humanEarly = calculateDailyRevenue(humanOnly, earlyMacro);
        const aiEarly = calculateDailyRevenue(aiHeavy, earlyMacro);
        const aiLate = calculateDailyRevenue(aiHeavy, lateMacro);
        expect(aiLate).toBeGreaterThan(aiEarly);
        expect(aiLate).toBeGreaterThan(humanEarly);
    });
});

describe('getEffectiveHumanSalary', () => {
    it('returns positive salary with fiat and default macro', () => {
        const company = makeCompany({ industry: 'ai_ml' });
        const macro = makeMacro({ monetaryStandard: 'fiat', cumulativeInflation: 0 });
        expect(getEffectiveHumanSalary(company, macro)).toBeGreaterThan(0);
    });

    it('increases with cumulative inflation under fiat', () => {
        const company = makeCompany({ industry: 'ai_ml' });
        const base = makeMacro({ monetaryStandard: 'fiat', cumulativeInflation: 0 });
        const inflated = makeMacro({ monetaryStandard: 'fiat', cumulativeInflation: 0.1 });
        expect(getEffectiveHumanSalary(company, inflated)).toBeGreaterThan(getEffectiveHumanSalary(company, base));
    });

    it('increases with cumulative inflation under transitional (high-inflation phase)', () => {
        const company = makeCompany({ industry: 'ai_ml' });
        const base = makeMacro({ monetaryStandard: 'transitional', cumulativeInflation: 0 });
        const inflated = makeMacro({ monetaryStandard: 'transitional', cumulativeInflation: 0.4 });
        expect(getEffectiveHumanSalary(company, inflated)).toBeGreaterThan(getEffectiveHumanSalary(company, base));
        expect(getEffectiveHumanSalary(company, inflated)).toBeCloseTo(getEffectiveHumanSalary(company, base) * 1.4, 0);
    });

    it('is lower with high unemployment (no scarcity bonus)', () => {
        const company = makeCompany({ industry: 'ai_ml' });
        const lowUnemp = makeMacro({ unemploymentRate: 0.03 });
        const highUnemp = makeMacro({ unemploymentRate: 0.15 });
        expect(getEffectiveHumanSalary(company, highUnemp)).toBeLessThan(getEffectiveHumanSalary(company, lowUnemp));
    });

    it('reduces unemployment discount when inflation is high so wages track inflation', () => {
        const company = makeCompany({ industry: 'ai_ml' });
        const highUnempLowInflation = makeMacro({
            monetaryStandard: 'fiat',
            cumulativeInflation: 0.5,
            inflationRate: 0.03,
            unemploymentRate: 0.2
        });
        const highUnempHighInflation = makeMacro({
            monetaryStandard: 'fiat',
            cumulativeInflation: 0.5,
            inflationRate: 0.15,
            unemploymentRate: 0.2
        });
        expect(getEffectiveHumanSalary(company, highUnempHighInflation)).toBeGreaterThan(
            getEffectiveHumanSalary(company, highUnempLowInflation)
        );
    });

    it('increases with humanLaborScarcityMultiplier when demand exceeds supply', () => {
        const company = makeCompany({ industry: 'ai_ml' });
        const macro = makeMacro({ humanLaborScarcityMultiplier: 1 });
        const scarce = makeMacro({ humanLaborScarcityMultiplier: 2 });
        expect(getEffectiveHumanSalary(company, scarce)).toBeGreaterThan(getEffectiveHumanSalary(company, macro));
    });
});

describe('calculateDailyCosts', () => {
    it('returns DailyCosts with total at least fixed costs (payroll, ai, infra, debt)', () => {
        const company = makeCompany({ industry: 'ai_ml', humanEmployees: 100 });
        const macro = makeMacro();
        const costs = calculateDailyCosts(company, macro);
        const fixed = costs.payroll + costs.aiServices + costs.infrastructure + costs.debtService;
        expect(costs.total).toBeGreaterThanOrEqual(fixed);
        const discretionary = costs.total - fixed;
        expect(discretionary).toBeGreaterThanOrEqual(0);
        expect(costs.rdSpend + costs.marketingSpend).toBeLessThanOrEqual(discretionary);
    });

    it('includes payroll and infrastructure for human employees', () => {
        const company = makeCompany({ industry: 'ai_ml', humanEmployees: 50 });
        const macro = makeMacro();
        const costs = calculateDailyCosts(company, macro);
        expect(costs.payroll).toBeGreaterThan(0);
        expect(costs.infrastructure).toBeGreaterThan(0);
    });

    it('returns same dailyCosts.total regardless of weeklyRevenue (smoothed discretionary)', () => {
        const company = makeCompany({
            industry: 'ai_ml',
            humanEmployees: 50,
            trailingAnnualRevenue: 10e6,
            dailyRevenue: 30_000
        });
        const macro = makeMacro();
        company.dailyCosts = calculateDailyCosts(company, macro);
        const totalWithZeroWeekly = calculateDailyCosts(company, macro).total;
        company.weeklyRevenue = 200_000;
        const costsWithAccumulatedWeekly = calculateDailyCosts(company, macro);
        expect(costsWithAccumulatedWeekly.total).toBe(totalWithZeroWeekly);
    });
});

describe('calculateValuation', () => {
    it('returns 0 when annual revenue is 0', () => {
        const company = makeCompany({
            industry: 'ai_ml',
            marketShare: 0,
            trailingAnnualRevenue: 0,
            dailyRevenue: 0
        });
        const macro = makeMacro();
        expect(calculateAnnualRevenue(company, macro)).toBe(0);
        expect(calculateValuation(company, macro)).toBe(0);
    });

    it('returns positive valuation when revenue is positive', () => {
        const company = makeCompany({
            industry: 'ai_ml',
            trailingAnnualRevenue: 1e6,
            dailyRevenue: 0
        });
        const macro = makeMacro();
        expect(calculateValuation(company, macro)).toBeGreaterThan(0);
    });

    it('reduces valuation when company has net debt', () => {
        const company = makeCompany({
            industry: 'ai_ml',
            trailingAnnualRevenue: 1e6,
            cash: 0,
            totalDebt: 5e6
        });
        const macro = makeMacro();
        const withDebt = calculateValuation(company, macro);
        const noDebtCompany = makeCompany({
            industry: 'ai_ml',
            trailingAnnualRevenue: 1e6,
            cash: 5e6,
            totalDebt: 0
        });
        const withoutDebt = calculateValuation(noDebtCompany, macro);
        expect(withDebt).toBeLessThan(withoutDebt);
    });

    it('reduces valuation when stock index events apply', () => {
        const company = makeCompany({
            industry: 'ai_ml',
            id: 'stock-event-test',
            trailingAnnualRevenue: 1e6
        });
        const macroNoEvent = makeMacro();
        const macroWithEvent = makeMacro({ stockIndexEventFactors: { crash: 0.8 } });
        const withoutEvent = calculateValuation(company, macroNoEvent);
        const withEvent = calculateValuation(company, macroWithEvent);
        expect(withEvent).toBeLessThan(withoutEvent);
    });

    it('different company ids get different stock-index sensitivity (beta)', () => {
        const macro = makeMacro({ stockIndexEventFactors: { crash: 0.8 } });
        const companyA = makeCompany({
            industry: 'ai_ml',
            id: 'company-beta-a',
            trailingAnnualRevenue: 1e6
        });
        const companyB = makeCompany({
            industry: 'ai_ml',
            id: 'company-beta-b',
            trailingAnnualRevenue: 1e6
        });
        const valA = calculateValuation(companyA, macro);
        const valB = calculateValuation(companyB, macro);
        expect(valA).not.toBe(valB);
    });

    it('under Bitcoin standard, valuation is capped at 1x annual earnings when profitable', () => {
        const annualRevenue = 1e6;
        const profitMargin = 0.2;
        const annualEarnings = annualRevenue * profitMargin;
        const company = makeCompany({
            industry: 'ai_ml',
            trailingAnnualRevenue: annualRevenue,
            profitMargin
        });
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            globalGdpBtc: 1e9
        });
        const valuation = calculateValuation(company, macro);
        expect(valuation).toBeLessThanOrEqual(annualEarnings);
        expect(valuation).toBeGreaterThan(0);
    });

    it('under fiat, valuation can exceed 1x annual earnings', () => {
        const annualRevenue = 1e6;
        const profitMargin = 0.1;
        const annualEarnings = annualRevenue * profitMargin;
        const company = makeCompany({
            industry: 'ai_ml',
            trailingAnnualRevenue: annualRevenue,
            profitMargin
        });
        const macro = makeMacro({ monetaryStandard: 'fiat' });
        const valuation = calculateValuation(company, macro);
        expect(valuation).toBeGreaterThan(annualEarnings);
    });

    it('under Bitcoin uses effective BTC GDP when macro.globalGdpBtc is unset (matches TAM / revenue path)', () => {
        const company = makeCompany({
            industry: 'ai_ml',
            trailingAnnualRevenue: 5e6,
            marketShare: 2,
            profitMargin: 0.15,
            cash: 100,
            totalDebt: 0
        });
        const withUnsetField = makeMacro({
            monetaryStandard: 'bitcoin',
            globalGdpBtc: undefined,
            btcPerDollarAtTransition: 1e-8,
            globalGdp: 50e12
        });
        const withField = makeMacro({
            monetaryStandard: 'bitcoin',
            globalGdpBtc: getEffectiveGlobalGdpBtc(withUnsetField),
            btcPerDollarAtTransition: 1e-8,
            globalGdp: 50e12
        });
        const vUnset = calculateValuation(company, withUnsetField);
        const vField = calculateValuation(company, withField);
        expect(vUnset).toBeGreaterThan(0);
        expect(vField).toBeGreaterThan(0);
        expect(Math.abs(vUnset - vField) / Math.max(vField, 1)).toBeLessThan(0.02);
    });
});

describe('suggestedLicenseValue', () => {
    it('returns 0 when milestone is not found', () => {
        const company = makeCompany({ industry: 'ai_ml', valuation: 1e6 });
        company.techState.unlockedMilestones = [];
        expect(suggestedLicenseValue('nonexistent_milestone', company)).toBe(0);
    });

    it('returns 0 when company has not unlocked the milestone', () => {
        const company = makeCompany({ industry: 'ai_ml', valuation: 1e6 });
        company.techState.unlockedMilestones = [];
        expect(suggestedLicenseValue('agi', company)).toBe(0);
    });

    it('returns 0 when company valuation is 0', () => {
        const company = makeCompany({ industry: 'ai_ml', valuation: 0 });
        company.techState.unlockedMilestones = ['agi'];
        expect(suggestedLicenseValue('agi', company)).toBe(0);
    });

    it('returns positive value when milestone is unlocked', () => {
        const company = makeCompany({ industry: 'ai_ml', valuation: 2e6 });
        company.techState.unlockedMilestones = ['agi'];
        expect(suggestedLicenseValue('agi', company)).toBeGreaterThan(0);
    });
});

describe('suggestedPatentLicenseValue', () => {
    it('returns 0 when patent is not found', () => {
        const company = makeCompany({ industry: 'ai_ml', valuation: 1e6 });
        expect(suggestedPatentLicenseValue('nonexistent_patent', company, null)).toBe(0);
    });

    it('returns 0 when licensor has not unlocked the patent', () => {
        const company = makeCompany({ industry: 'ai_ml', valuation: 1e6 });
        company.techState.unlockedPatents = [];
        expect(suggestedPatentLicenseValue('some_patent_id', company, null)).toBe(0);
    });

    it('returns positive value for unlocked patent with matching licensee industry', () => {
        const patentId = getPatentsForIndustry('ai_ml')[0].id;
        const licensor = makeCompany({ industry: 'ai_ml', valuation: 2e6 });
        const licensee = makeCompany({ id: 'c2', industry: 'ai_ml' });
        licensor.techState.unlockedPatents = [patentId];

        expect(suggestedPatentLicenseValue(patentId, licensor, licensee)).toBeGreaterThan(0);
    });
});

describe('suggestedBusinessUnitValue', () => {
    it('returns 0 for invalid revenue share', () => {
        const company = makeCompany({ trailingAnnualRevenue: 1e6 });
        const macro = makeMacro();
        expect(suggestedBusinessUnitValue(0, company, macro)).toBe(0);
        expect(suggestedBusinessUnitValue(-1, company, macro)).toBe(0);
        expect(suggestedBusinessUnitValue(101, company, macro)).toBe(0);
    });

    it('returns 0 when annual revenue is zero', () => {
        const company = makeCompany({ marketShare: 0, trailingAnnualRevenue: 0, dailyRevenue: 0 });
        const macro = makeMacro();
        expect(getAnnualRevenue(company, macro)).toBe(0);
        expect(suggestedBusinessUnitValue(25, company, macro)).toBe(0);
    });

    it('is lower under Bitcoin P/S ratio than fiat for same company', () => {
        const company = makeCompany({ trailingAnnualRevenue: 5e6, industry: 'ai_ml' });
        const fiat = makeMacro({ monetaryStandard: 'fiat' });
        const btc = makeMacro({ monetaryStandard: 'bitcoin', globalGdpBtc: 1e9 });
        const fiatVal = suggestedBusinessUnitValue(10, company, fiat);
        const btcVal = suggestedBusinessUnitValue(10, company, btc);
        expect(fiatVal).toBeGreaterThan(0);
        expect(btcVal).toBeGreaterThan(0);
        expect(btcVal).toBeLessThan(fiatVal);
    });
});

describe('getMonetaryStandardRevenueMultiplier', () => {
    it('treats undefined btcDeflationRate as 0 when GDP in BTC is unset', () => {
        const base = makeMacro({
            monetaryStandard: 'bitcoin',
            globalGdpBtc: undefined,
            btcDeflationRate: undefined
        });
        expect(getMonetaryStandardRevenueMultiplier(base)).toBe(1);
    });

    it('uses deflation shortcut when Bitcoin and globalGdpBtc is unset', () => {
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            globalGdpBtc: undefined,
            btcDeflationRate: 0.02
        });
        expect(getMonetaryStandardRevenueMultiplier(macro)).toBeCloseTo(0.98, 5);
    });
});
