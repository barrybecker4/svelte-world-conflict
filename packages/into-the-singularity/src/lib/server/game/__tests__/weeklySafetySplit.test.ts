import { describe, it, expect } from 'vitest';
import type { Company, GameState } from '#lib/game/types.js';
import { processOneCompanyWeekly } from '../weekly/WeeklyUpdateProcessor';

function makeMacro(): GameState['macro'] {
    return {
        currentDate: new Date('2030-01-08'),
        regulatoryEnvironment: { ai_ml: 0.5 },
        bitcoinAdoption: 0,
        monetaryStandard: 'fiat',
        cumulativeInflation: 0,
        globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } },
        aiProductivityGain: 0,
        techProgressMultiplier: {},
        globalTechProgressPolicyMultiplier: 1.0,
        achievedMilestones: [],
        achievedMilestoneDates: {},
        politicalStability: 0.5,
        fearIndex: 20,
        gdpGrowthRate: 0.025,
        globalGdp: 1e14,
        inflationRate: 0.03,
        interestRate: 0.05,
        unemploymentRate: 0.05,
        debtToGdp: 1.0,
        laborForce: 1e8,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 100 },
        marketSentiment: 0.5,
        fiatConfidence: 95,
        btcCirculatingSupply: 19_000_000,
        btcDeflationRate: 0,
        globalPopulation: 8e9,
        populationGrowthRateMultiplier: 1,
        lifeExpectancy: 75,
        ubiAmount: 0,
        activeEvents: [],
        pendingCascades: [],
        occurredEventIds: [],
        policyDecisions: new Map(),
        policyOutcomeLedger: new Map(),
        resolvedPolicyQuestionIds: new Set(),
        pendingPolicyQuestions: [],
        yearsElapsed: 0,
        singularityReached: false,
        aggregateWealth: 1,
        previousAggregateWealth: 1,
        wealthChangeRate: 0,
        assetCorrelations: {},
        corporateTaxPolicy: 'flat',
        corporateTaxRateFlat: 0.21,
        corporateAnnualBaseFee: 0,
        energyThroughputTwPerDay: 1,
        energyCostMultiplier: 1,
        unemploymentHistory: [0.05],
        previousUnemploymentRate: 0.05,
        interestRateHistory: [0.05],
        previousInterestRateForMarketPricing: 0.05,
        effectiveInterestRate: 0.05,
        marketStress: 0,
        expectedInflation: 0.03,
        expectedInterestRate: 0.05,
        lastGdpUpdate: new Date('2030-01-01'),
        lastInflationUpdate: new Date('2030-01-01'),
        lastUnemploymentUpdate: new Date('2030-01-01'),
        lastInterestRateUpdate: new Date('2030-01-01'),
        lastBtcSupplyDecay: new Date('2030-01-01')
    } as unknown as GameState['macro'];
}

function makeCompany(overrides: Partial<Company> = {}): Company {
    return {
        id: 'c1',
        name: 'Co',
        founderId: 'founder-1',
        industry: 'ai_ml',
        location: 'san_francisco',
        status: 'active',
        cash: 100_000_000,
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
        trailingAnnualRevenue: 50_000_000,
        revenueGrowthRate: 0,
        valuation: 100_000_000,
        valuationAtStartOfYear: 100_000_000,
        sharesOutstanding: 1_000_000,
        sharePrice: 100,
        profitMargin: 0.2,
        netWorth: 100_000_000,
        marketShare: 0.01,
        productQuality: 50,
        brandStrength: 50,
        humanEmployees: 100,
        aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
        humanWorkforce: { count: 100, averageSalary: 100_000 },
        weeklyBudget: {
            rdPercent: 50,
            marketingPercent: 0,
            engineeringPercent: 0,
            manufacturingPercent: 0,
            aiPayrollPercent: 0,
            hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
            investmentOrders: [],
            rdSafetyShare: 0
        },
        weeklyBudgetRemaining: 1_000_000,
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
        humanityMetrics: { jobsCreatedNet: 0, massLayoffs: 0 },
        timeVote: 1,
        ...overrides
    } as unknown as Company;
}

function makeState(c: Company): GameState {
    const map = new Map<string, Company>();
    map.set(c.id, c);
    return {
        companies: map,
        macro: makeMacro(),
        eventLog: [],
        currentDate: new Date('2030-01-08'),
        config: { startDate: new Date('2030-01-01') },
        proposals: new Map()
    } as unknown as GameState;
}

describe('R&D safety/capability split — capability bucket exclusion', () => {
    it('rdSafetyShare = 100 → no capability progress: cumulativeRDSpend stays 0 and milestone progress is zero', () => {
        const c = makeCompany();
        c.weeklyBudget.rdSafetyShare = 100;
        c.techState.rdFocus = 'advanced_llms';
        const state = makeState(c);
        processOneCompanyWeekly(c, state);
        expect(c.techState.cumulativeRDSpend).toBe(0);
        expect(c.techState.milestoneProgress.get('advanced_llms') ?? 0).toBe(0);
    });

    it('rdSafetyShare = 0 → all R&D goes to capability: cumulativeRDSpend grows and milestone advances', () => {
        const c = makeCompany();
        c.weeklyBudget.rdSafetyShare = 0;
        c.techState.rdFocus = 'advanced_llms';
        const state = makeState(c);
        processOneCompanyWeekly(c, state);
        expect(c.techState.cumulativeRDSpend).toBeGreaterThan(0);
        expect(c.techState.milestoneProgress.get('advanced_llms') ?? 0).toBeGreaterThan(0);
    });

    it('rdSafetyShare = 50 → capability spend is roughly half of full allocation', () => {
        const c0 = makeCompany();
        c0.weeklyBudget.rdSafetyShare = 0;
        c0.techState.rdFocus = 'advanced_llms';
        const s0 = makeState(c0);
        processOneCompanyWeekly(c0, s0);
        const fullCapability = c0.techState.cumulativeRDSpend;

        const c50 = makeCompany();
        c50.weeklyBudget.rdSafetyShare = 50;
        c50.techState.rdFocus = 'advanced_llms';
        const s50 = makeState(c50);
        processOneCompanyWeekly(c50, s50);
        const halfCapability = c50.techState.cumulativeRDSpend;

        expect(fullCapability).toBeGreaterThan(0);
        expect(halfCapability).toBeGreaterThan(0);
        expect(halfCapability).toBeLessThan(fullCapability);
        expect(halfCapability / fullCapability).toBeCloseTo(0.5, 1);
    });

    it('rdSafetyShare = 100 still increments safetyScore + cumulativeSafetyResearch', () => {
        const c = makeCompany();
        c.weeklyBudget.rdSafetyShare = 100;
        const state = makeState(c);
        processOneCompanyWeekly(c, state);
        expect(c.safetyScore!).toBeGreaterThan(0);
        expect(c.cumulativeSafetyResearch!).toBeGreaterThan(0);
    });

    it('rdSafetyShare default (undefined) behaves identically to 0 (full capability)', () => {
        const cDefault = makeCompany();
        cDefault.weeklyBudget.rdSafetyShare = undefined;
        cDefault.techState.rdFocus = 'advanced_llms';
        const sDefault = makeState(cDefault);
        processOneCompanyWeekly(cDefault, sDefault);

        const cZero = makeCompany();
        cZero.weeklyBudget.rdSafetyShare = 0;
        cZero.techState.rdFocus = 'advanced_llms';
        const sZero = makeState(cZero);
        processOneCompanyWeekly(cZero, sZero);

        expect(cDefault.techState.cumulativeRDSpend).toBe(cZero.techState.cumulativeRDSpend);
        expect(cDefault.safetyScore ?? 0).toBe(cZero.safetyScore ?? 0);
    });
});

describe('R&D safety/capability split — score evolution', () => {
    it('repeated weekly ticks at high safety share grow safetyScore monotonically (until cap or steady state)', () => {
        const c = makeCompany();
        c.weeklyBudget.rdSafetyShare = 100;
        const state = makeState(c);
        let prev = 0;
        for (let i = 0; i < 6; i++) {
            processOneCompanyWeekly(c, state);
            expect(c.safetyScore!).toBeGreaterThan(prev);
            prev = c.safetyScore!;
        }
    });

    it('switching to safety share 0 after build-up causes safetyScore to decay', () => {
        const c = makeCompany();
        c.weeklyBudget.rdSafetyShare = 100;
        const state = makeState(c);
        for (let i = 0; i < 12; i++) processOneCompanyWeekly(c, state);
        const peak = c.safetyScore!;
        expect(peak).toBeGreaterThan(0);

        c.weeklyBudget.rdSafetyShare = 0;
        for (let i = 0; i < 12; i++) processOneCompanyWeekly(c, state);
        expect(c.safetyScore!).toBeLessThan(peak);
    });
});
