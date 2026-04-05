import { describe, it, expect } from 'vitest';
import type { Company, Industry } from '$lib/game/types';
import { computeGuidanceBonus } from '$lib/game/constants/budget/budgetEfficiencyBonuses';
import {
    getManufacturingEfficiencyMultiplier,
    getEngineeringEfficiencyMultiplier,
    INDUSTRY_BUDGET_PREFERENCES,
    getMarketingOutlierBelow,
    getEngMfgOutlierBelow,
    getManufacturingAdequatePercent,
    getEngineeringAdequatePercent,
    calculateBudgetAllocationEfficiency,
    getSpendingEffectivenessMultiplier,
    getMaxAchievableQuality,
    getMaxAchievableBrand,
    getAboveAdequateMultiplier
} from '$lib/game/constants/industryBudgetPreferences';
import { getWeeklyBrandDecay, getWeeklyQualityDecay } from '$lib/server/game/weekly/WeeklyUpdateProcessor';
import {
    BRAND_DECAY_PER_MONTH,
    QUALITY_DECAY_PER_MONTH,
    QUALITY_DECAY_MULTIPLIER_WHEN_LOW_ENG_MFG,
    WEEKS_PER_MONTH
} from '$lib/game/constants/gameConstants';

function makeCompanyForDecay(overrides: {
    industry?: Industry;
    marketingPercent?: number;
    engineeringPercent?: number;
    manufacturingPercent?: number;
    productQuality?: number;
    brandStrength?: number;
}): Company {
    const wb = {
        rdPercent: 20,
        marketingPercent: overrides.marketingPercent ?? 15,
        engineeringPercent: overrides.engineeringPercent ?? 5,
        manufacturingPercent: overrides.manufacturingPercent ?? 5,
        aiPayrollPercent: 0,
        hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
        investmentOrders: [],
        loanRequest: 0,
        loanRepayment: 0
    };
    return {
        id: 'c1',
        name: 'Test',
        founderId: 'p1',
        industry: overrides.industry ?? 'ai_ml',
        location: 'san_francisco',
        status: 'active',
        cash: 0,
        creditLine: 0,
        creditUsed: 0,
        totalDebt: 0,
        dailyRevenue: 0,
        dailyCosts: {
            payroll: 0,
            aiServices: 0,
            infrastructure: 0,
            debtService: 0,
            rdSpend: 0,
            marketingSpend: 0,
            total: 0
        },
        weeklyRevenue: 0,
        trailingAnnualRevenue: 0,
        revenueGrowthRate: 0,
        valuation: 0,
        valuationAtStartOfYear: 0,
        sharesOutstanding: 0,
        sharePrice: 0,
        profitMargin: 0,
        netWorth: 0,
        marketShare: 0,
        productQuality: overrides.productQuality ?? 50,
        brandStrength: overrides.brandStrength ?? 50,
        humanEmployees: 0,
        aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
        humanWorkforce: { count: 0, averageSalary: 0 },
        weeklyBudget: wb,
        weeklyBudgetRemaining: 0,
        portfolio: { stock_index: 0, bond_index: 0, gold: 0, bitcoin: 0, real_estate: 0, player_companies: new Map() },
        techState: {
            cumulativeRDSpend: 0,
            rdEfficiency: 1,
            milestoneProgress: new Map(),
            unlockedMilestones: [],
            firstMoverBonuses: new Map(),
            rdFocus: null,
            unlockedPatents: [],
            patentProgress: new Map()
        },
        humanityMetrics: {
            techAcceleration: 0,
            jobsCreatedNet: 0,
            ubiContributions: 0,
            openResearch: 0,
            crisisMitigation: 0,
            survivalBonus: 0,
            massLayoffs: 0,
            workerExploitation: 0,
            crisisProfiteering: 0
        },
        timeVote: 1
    } as Company;
}

describe('Budget allocation consequences - efficiency curves', () => {
    it('manufacturing efficiency is 0.2 at 0% for default industry', () => {
        expect(getManufacturingEfficiencyMultiplier('ai_ml', 0)).toBe(0.2);
    });

    it('manufacturing efficiency is 0.9 at adequate percent (default 5%) for ai_ml', () => {
        const adequate = getManufacturingAdequatePercent(INDUSTRY_BUDGET_PREFERENCES.ai_ml);
        expect(adequate).toBe(5);
        expect(getManufacturingEfficiencyMultiplier('ai_ml', 5)).toBeCloseTo(0.9, 10);
    });

    it('manufacturing efficiency above adequate scales to 1.1 at 100%', () => {
        const eff = getManufacturingEfficiencyMultiplier('ai_ml', 100);
        expect(eff).toBeCloseTo(1.1, 10);
    });

    it('engineering efficiency is 0.25 at 0% for default industry', () => {
        expect(getEngineeringEfficiencyMultiplier('ai_ml', 0)).toBe(0.25);
    });

    it('engineering efficiency is 0.9 at adequate percent (default 7%) for ai_ml', () => {
        const adequate = getEngineeringAdequatePercent(INDUSTRY_BUDGET_PREFERENCES.ai_ml);
        expect(adequate).toBe(7);
        expect(getEngineeringEfficiencyMultiplier('ai_ml', 7)).toBeCloseTo(0.9, 10);
    });

    it('engineering efficiency above adequate scales to 1.05 at 100%', () => {
        const eff = getEngineeringEfficiencyMultiplier('ai_ml', 100);
        expect(eff).toBeCloseTo(1.05, 10);
    });

    it('semiconductors uses higher adequate thresholds', () => {
        expect(getManufacturingAdequatePercent(INDUSTRY_BUDGET_PREFERENCES.semiconductors)).toBe(8);
        expect(getEngineeringAdequatePercent(INDUSTRY_BUDGET_PREFERENCES.semiconductors)).toBe(10);
        expect(getManufacturingEfficiencyMultiplier('semiconductors', 0)).toBe(0.2);
        expect(getManufacturingEfficiencyMultiplier('semiconductors', 8)).toBeCloseTo(0.9, 10);
        expect(getEngineeringEfficiencyMultiplier('semiconductors', 10)).toBeCloseTo(0.9, 10);
    });
});

describe('Budget allocation consequences - brand decay', () => {
    it('returns positive decay when marketing below industry outlier threshold', () => {
        const company = makeCompanyForDecay({ marketingPercent: 1, productQuality: 50 });
        expect(getMarketingOutlierBelow(INDUSTRY_BUDGET_PREFERENCES.ai_ml)).toBe(8);
        expect(getWeeklyBrandDecay(company)).toBeGreaterThan(0);
    });

    it('returns zero decay when marketing at or above outlier threshold', () => {
        const company = makeCompanyForDecay({ marketingPercent: 8 });
        expect(getWeeklyBrandDecay(company)).toBe(0);
        const companyAbove = makeCompanyForDecay({ marketingPercent: 10 });
        expect(getWeeklyBrandDecay(companyAbove)).toBe(0);
    });

    it('brand decay is higher when marketing is exactly 0% than when slightly above', () => {
        const companyZero = makeCompanyForDecay({ marketingPercent: 0, productQuality: 100 });
        const companyLow = makeCompanyForDecay({ marketingPercent: 1, productQuality: 100 });
        const decayZero = getWeeklyBrandDecay(companyZero);
        const decayLow = getWeeklyBrandDecay(companyLow);
        expect(decayZero).toBeGreaterThan(decayLow);
        expect(decayZero).toBeGreaterThan(BRAND_DECAY_PER_MONTH / WEEKS_PER_MONTH);
    });

    it('brand decay amount increases when product quality is low', () => {
        const companyLowQuality = makeCompanyForDecay({ marketingPercent: 0, productQuality: 0 });
        const companyHighQuality = makeCompanyForDecay({ marketingPercent: 0, productQuality: 100 });
        const decayLow = getWeeklyBrandDecay(companyLowQuality);
        const decayHigh = getWeeklyBrandDecay(companyHighQuality);
        expect(decayLow).toBeGreaterThan(decayHigh);
        expect(decayHigh).toBeGreaterThan(BRAND_DECAY_PER_MONTH / WEEKS_PER_MONTH);
    });
});

describe('Budget allocation consequences - quality decay', () => {
    it('returns positive decay when eng+mfg below industry outlier threshold', () => {
        const company = makeCompanyForDecay({ engineeringPercent: 1, manufacturingPercent: 1 });
        expect(getEngMfgOutlierBelow(INDUSTRY_BUDGET_PREFERENCES.ai_ml)).toBe(8);
        expect(getWeeklyQualityDecay(company)).toBeGreaterThan(0);
    });

    it('returns zero decay when eng+mfg at or above combined minAdvisable threshold', () => {
        const companyAtThreshold = makeCompanyForDecay({ engineeringPercent: 7, manufacturingPercent: 6 });
        expect(getWeeklyQualityDecay(companyAtThreshold)).toBe(0);
        const companyAbove = makeCompanyForDecay({ engineeringPercent: 10, manufacturingPercent: 5 });
        expect(getWeeklyQualityDecay(companyAbove)).toBe(0);
    });

    it('quality decay scales with how far below threshold (0 eng+0 mfg gives base * mult * scale)', () => {
        const company = makeCompanyForDecay({ engineeringPercent: 0, manufacturingPercent: 0 });
        const engMin = 10;
        const mfgMin = 3;
        const combinedMin = engMin + mfgMin;
        const threshold = Math.max(getEngMfgOutlierBelow(INDUSTRY_BUDGET_PREFERENCES.ai_ml), combinedMin);
        const belowThresholdScale = 1 + (threshold - 0) / Math.max(1, threshold);
        const expected =
            (QUALITY_DECAY_PER_MONTH * QUALITY_DECAY_MULTIPLIER_WHEN_LOW_ENG_MFG * belowThresholdScale) /
            WEEKS_PER_MONTH;
        expect(getWeeklyQualityDecay(company)).toBeCloseTo(expected, 10);
    });
});

describe('Budget allocation consequences - multi-week impact', () => {
    it('low marketing leads to meaningful brand decline over 12 weeks', () => {
        const company = makeCompanyForDecay({
            marketingPercent: 0,
            brandStrength: 100,
            productQuality: 50
        });
        let brand = company.brandStrength;
        for (let week = 0; week < 12; week++) {
            company.brandStrength = brand;
            const decay = getWeeklyBrandDecay(company);
            brand = Math.max(0, brand - decay);
        }
        expect(brand).toBeLessThan(90);
        expect(brand).toBeGreaterThan(0);
    });

    it('low eng+mfg leads to meaningful quality decline over 12 weeks (no R&D simulated)', () => {
        const company = makeCompanyForDecay({
            engineeringPercent: 0,
            manufacturingPercent: 0,
            productQuality: 100
        });
        let quality = company.productQuality;
        for (let week = 0; week < 12; week++) {
            company.productQuality = quality;
            const decay = getWeeklyQualityDecay(company);
            quality = Math.max(0, quality - decay);
        }
        expect(quality).toBeLessThan(90);
        expect(quality).toBeGreaterThanOrEqual(0);
    });
});

describe('Budget allocation consequences - spending effectiveness', () => {
    it('getSpendingEffectivenessMultiplier returns 1 when at or above threshold', () => {
        expect(getSpendingEffectivenessMultiplier(10, 10)).toBe(1);
        expect(getSpendingEffectivenessMultiplier(15, 10)).toBe(1);
    });

    it('getSpendingEffectivenessMultiplier scales linearly below threshold', () => {
        expect(getSpendingEffectivenessMultiplier(5, 10)).toBe(0.5);
        expect(getSpendingEffectivenessMultiplier(2.1, 7)).toBeCloseTo(0.3, 5);
    });
});

describe('Budget allocation consequences - allocation caps', () => {
    it('getMaxAchievableBrand caps at ~56 for 0.7% marketing vs 5% minAdvisable', () => {
        const cap = getMaxAchievableBrand({ marketingPercent: 0.7 }, 'ai_ml');
        expect(cap).toBeCloseTo(56, 0);
    });

    it('getMaxAchievableBrand gives 95 at adequate (5%), 100 only above adequate (e.g. 6% = 1.2x)', () => {
        expect(getMaxAchievableBrand({ marketingPercent: 5 }, 'ai_ml')).toBe(95);
        expect(getMaxAchievableBrand({ marketingPercent: 6 }, 'ai_ml')).toBe(100);
        expect(getMaxAchievableBrand({ marketingPercent: 10 }, 'ai_ml')).toBe(100);
    });

    it('getMaxAchievableQuality caps low for minimal eng/mfg/rd allocations', () => {
        const cap = getMaxAchievableQuality(
            { engineeringPercent: 2.1, manufacturingPercent: 3.1, rdPercent: 2.7 },
            'ai_ml'
        );
        expect(cap).toBeLessThan(75);
        expect(cap).toBeGreaterThan(50);
    });
});

describe('Budget allocation consequences - budget efficiency range', () => {
    it('very bad allocation yields efficiency at floor 0.25 or above, and below 1.0', () => {
        const veryBadBudget = {
            rdPercent: 0,
            marketingPercent: 0,
            manufacturingPercent: 0,
            engineeringPercent: 0
        };
        const efficiency = calculateBudgetAllocationEfficiency(veryBadBudget, 'ai_ml');
        expect(efficiency).toBeGreaterThanOrEqual(0.25);
        expect(efficiency).toBeLessThan(1.3);
    });

    it('allocation below penalty thresholds yields efficiency clearly below 1.0', () => {
        const belowPenaltyBudget = {
            rdPercent: 5,
            marketingPercent: 0,
            manufacturingPercent: 0,
            engineeringPercent: 2
        };
        const efficiency = calculateBudgetAllocationEfficiency(belowPenaltyBudget, 'ai_ml');
        expect(efficiency).toBeLessThan(1.0);
        expect(efficiency).toBeGreaterThanOrEqual(0.25);
    });

    it('allocation above bonus threshold yields efficiency boost', () => {
        const aboveBonusBudget = {
            rdPercent: 72,
            marketingPercent: 8,
            manufacturingPercent: 5,
            engineeringPercent: 10
        };
        const efficiency = calculateBudgetAllocationEfficiency(aboveBonusBudget, 'ai_ml');
        expect(efficiency).toBeGreaterThan(1.0);
        expect(efficiency).toBeLessThanOrEqual(1.3);
    });

    it('uniform shrink that lifts reserve from under 5% to at least 5% increases efficiency by at least the reserve penalty', () => {
        const tight = {
            rdPercent: 24,
            marketingPercent: 24,
            manufacturingPercent: 24,
            engineeringPercent: 27
        };
        const scale = 95 / 99;
        const scaled = {
            rdPercent: tight.rdPercent * scale,
            marketingPercent: tight.marketingPercent * scale,
            manufacturingPercent: tight.manufacturingPercent * scale,
            engineeringPercent: tight.engineeringPercent * scale
        };
        const effTight = calculateBudgetAllocationEfficiency(tight, 'ai_ml');
        const effScaled = calculateBudgetAllocationEfficiency(scaled, 'ai_ml');
        expect(effScaled).toBeGreaterThan(effTight);
        expect(effScaled - effTight).toBeGreaterThanOrEqual(0.03);
    });

    it('balance penalty lowers efficiency when a discretionary category exceeds 70%', () => {
        const balanced = { rdPercent: 70, marketingPercent: 10, manufacturingPercent: 10, engineeringPercent: 10 };
        const skewed = { rdPercent: 71, marketingPercent: 9, manufacturingPercent: 10, engineeringPercent: 10 };
        expect(calculateBudgetAllocationEfficiency(skewed, 'ai_ml')).toBeLessThan(
            calculateBudgetAllocationEfficiency(balanced, 'ai_ml')
        );
    });
});

describe('Budget guidance bonus helpers', () => {
    it('computeGuidanceBonus is maximal at center of minAdvisable–optimal band', () => {
        const guidance: [number, number, number, number] = [9, 15, 40, 70];
        expect(computeGuidanceBonus(27.5, guidance, 0.08)).toBeCloseTo(0.08, 10);
    });

    it('computeGuidanceBonus throws when optimal equals minimumAdvisable', () => {
        const guidance: [number, number, number, number] = [0, 15, 15, 50];
        expect(() => computeGuidanceBonus(15, guidance, 0.08)).toThrow(/optimal/);
    });

    it('getAboveAdequateMultiplier throws when adequatePercent is 100 or greater', () => {
        expect(() => getAboveAdequateMultiplier(100, 100, 0.2)).toThrow(/adequatePercent/);
    });
});
