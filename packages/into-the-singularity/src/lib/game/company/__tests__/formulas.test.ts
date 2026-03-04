import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Company, Industry, MacroState } from '$lib/game/types';
import { createEmptyPortfolio } from '$lib/game/market/investments';
import {
    getAnnualRevenue,
    getEffectiveHumanSalary,
    calculateDailyCosts,
    calculateDailyRevenue,
    calculateValuation,
    suggestedLicenseValue,
    suggestedPatentLicenseValue
} from '$lib/game/company/formulas';

function makeCompany(overrides: Partial<Company> & { industry: Industry }): Company {
    const dailyCosts = {
        payroll: 0,
        aiServices: 0,
        infrastructure: 0,
        debtService: 0,
        rdSpend: 0,
        marketingSpend: 0,
        total: 0
    };
    const base: Company = {
        id: 'c1',
        name: 'Test Co',
        founderId: 'p1',
        industry: 'ai_ml',
        location: 'san_francisco',
        status: 'active',
        cash: 1e6,
        creditLine: 0,
        creditUsed: 0,
        totalDebt: 0,
        dailyRevenue: 0,
        dailyCosts,
        weeklyRevenue: 0,
        trailingAnnualRevenue: 1e6,
        revenueGrowthRate: 0,
        valuation: 5e6,
        valuationAtStartOfYear: 5e6,
        sharesOutstanding: 1_000_000,
        sharePrice: 5,
        profitMargin: 0,
        netWorth: 6e6,
        marketShare: 0.01,
        productQuality: 50,
        brandStrength: 50,
        humanEmployees: 10,
        aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
        humanWorkforce: { count: 10, averageSalary: 100_000 },
        weeklyBudget: {
            rdPercent: 20,
            marketingPercent: 15,
            engineeringPercent: 0,
            manufacturingPercent: 0,
            aiPayrollPercent: 0,
            hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
            investmentOrders: [],
            loanRequest: 0,
            loanRepayment: 0
        },
        weeklyBudgetRemaining: 100_000,
        portfolio: createEmptyPortfolio(),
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
    };
    return { ...base, ...overrides };
}

function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        gdpGrowthRate: 0.025,
        globalGdp: 100e12,
        inflationRate: 0.03,
        interestRate: 0.05,
        unemploymentRate: 0.05,
        debtToGdp: 1,
        laborForce: 160e6,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstateIndex: 300000 },
        marketSentiment: 0.5,
        fearIndex: 20,
        monetaryStandard: 'fiat',
        fiatConfidence: 95,
        bitcoinAdoption: 1,
        btcCirculatingSupply: 19.5e6,
        btcDeflationRate: 0,
        cumulativeInflation: 0,
        yearsOnBtcStandard: 0,
        achievedMilestones: [],
        globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } },
        aiProductivityGain: 0,
        energyCostMultiplier: 1,
        techProgressMultiplier: {},
        globalPopulation: 8e9,
        populationGrowthRateMultiplier: 1,
        lifeExpectancy: 75,
        ubiAmount: 0,
        politicalStability: 0.8,
        regulatoryEnvironment: {
            ai_ml: 0.5,
            robotics: 0.5,
            biotech: 0.5,
            energy: 0.5,
            finance: 0.5,
            semiconductors: 0.5,
            consumer_tech: 0.5,
            defense: 0.5
        },
        activeEvents: [],
        pendingCascades: [],
        policyDecisions: new Map(),
        pendingPolicyQuestions: [],
        yearsElapsed: 0,
        singularityReached: false,
        lastGdpUpdate: new Date(),
        lastInflationUpdate: new Date(),
        lastUnemploymentUpdate: new Date(),
        lastInterestRateUpdate: new Date(),
        lastBitcoinAdoptionUpdate: new Date(),
        lastBtcSupplyDecay: new Date(),
        interestRateHistory: [0.05],
        effectiveInterestRate: 0.05,
        marketStress: 0,
        expectedInflation: 0.03,
        expectedInterestRate: 0.05,
        unemploymentHistory: [0.05],
        previousUnemploymentRate: 0.05,
        aggregateWealth: 0,
        previousAggregateWealth: 0,
        wealthChangeRate: 0,
        assetCorrelations: {
            stockBond: 0,
            stockGold: 0,
            stockBitcoin: 0,
            stockRealEstate: 0,
            bondGold: 0,
            bondBitcoin: 0,
            bondRealEstate: 0,
            goldBitcoin: 0.1,
            goldRealEstate: 0.1,
            bitcoinRealEstate: 0.1
        },
        ...overrides
    } as MacroState;
}

describe('getAnnualRevenue', () => {
    it('returns 0 when trailing and daily revenue are zero', () => {
        const company = makeCompany({
            industry: 'ai_ml',
            trailingAnnualRevenue: 0,
            dailyRevenue: 0
        });
        expect(getAnnualRevenue(company)).toBe(0);
    });

    it('uses trailing annual revenue when > 0', () => {
        const company = makeCompany({
            industry: 'ai_ml',
            trailingAnnualRevenue: 10_000_000,
            dailyRevenue: 1
        });
        expect(getAnnualRevenue(company)).toBe(10_000_000);
    });

    it('annualizes daily revenue when trailing is 0 and daily > 0', () => {
        const company = makeCompany({
            industry: 'ai_ml',
            trailingAnnualRevenue: 0,
            dailyRevenue: 1000
        });
        expect(getAnnualRevenue(company)).toBe(365_000);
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
        expect(getEffectiveHumanSalary(company, inflated)).toBeCloseTo(
            getEffectiveHumanSalary(company, base) * 1.4,
            0
        );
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
            trailingAnnualRevenue: 0,
            dailyRevenue: 0
        });
        const macro = makeMacro();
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
});

describe('suggestedLicenseValue', () => {
    it('returns 0 when milestone is not found', () => {
        const company = makeCompany({ industry: 'ai_ml', valuation: 1e6 });
        company.techState.unlockedMilestones = [];
        const macro = makeMacro();
        expect(suggestedLicenseValue('nonexistent_milestone', company, macro)).toBe(0);
    });

    it('returns 0 when company has not unlocked the milestone', () => {
        const company = makeCompany({ industry: 'ai_ml', valuation: 1e6 });
        company.techState.unlockedMilestones = [];
        const macro = makeMacro();
        expect(suggestedLicenseValue('agi', company, macro)).toBe(0);
    });

    it('returns 0 when company valuation is 0', () => {
        const company = makeCompany({ industry: 'ai_ml', valuation: 0 });
        company.techState.unlockedMilestones = ['agi'];
        const macro = makeMacro();
        expect(suggestedLicenseValue('agi', company, macro)).toBe(0);
    });
});

describe('suggestedPatentLicenseValue', () => {
    it('returns 0 when patent is not found', () => {
        const company = makeCompany({ industry: 'ai_ml', valuation: 1e6 });
        const macro = makeMacro();
        expect(suggestedPatentLicenseValue('nonexistent_patent', company, null, macro)).toBe(0);
    });

    it('returns 0 when licensor has not unlocked the patent', () => {
        const company = makeCompany({ industry: 'ai_ml', valuation: 1e6 });
        company.techState.unlockedPatents = [];
        const macro = makeMacro();
        expect(suggestedPatentLicenseValue('some_patent_id', company, null, macro)).toBe(0);
    });
});
