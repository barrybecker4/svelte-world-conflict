// Minimal fixtures for AI tests

import type { Company, GameState, MacroState, Industry } from '$lib/game/types';
import { DEFAULT_AI_STANCE } from '$lib/game/constants';
import type { AIDecisionContext } from '../shared/context';

const defaultDailyCosts = {
    payroll: 0,
    aiServices: 0,
    infrastructure: 0,
    debtService: 0,
    rdSpend: 0,
    marketingSpend: 0,
    total: 0
};

const defaultTechState = {
    cumulativeRDSpend: 0,
    rdEfficiency: 1,
    milestoneProgress: new Map<string, number>(),
    unlockedMilestones: [] as string[],
    firstMoverBonuses: new Map(),
    rdFocus: null as string | null,
    unlockedPatents: [],
    patentProgress: new Map()
};

const defaultMacro = {
    singularityReached: false,
    achievedMilestones: [] as string[],
    politicalStability: 50,
    regulatoryEnvironment: {} as Record<string, number>,
    bitcoinAdoption: 0,
    marketSentiment: 0.5,
    assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 100 }
};

const baseCompany: Company = {
    id: '',
    name: 'Test Co',
    founderId: 'p1',
    industry: 'ai_ml',
    location: 'san_francisco',
    status: 'active',
    cash: 1_000_000,
    creditLine: 0,
    creditUsed: 0,
    totalDebt: 0,
    dailyRevenue: 10_000,
    dailyCosts: defaultDailyCosts,
    weeklyRevenue: 0,
    trailingAnnualRevenue: 0,
    revenueGrowthRate: 0,
    valuation: 10_000_000,
    valuationAtStartOfYear: 0,
    sharesOutstanding: 1_000_000,
    sharePrice: 0,
    profitMargin: 0,
    netWorth: 0,
    marketShare: 0,
    productQuality: 50,
    brandStrength: 50,
    humanEmployees: 0,
    aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
    humanWorkforce: { count: 0, averageSalary: 0 },
    weeklyBudget: {
        rdPercent: 0,
        marketingPercent: 0,
        engineeringPercent: 0,
        manufacturingPercent: 0,
        aiPayrollPercent: 0,
        hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
        investmentOrders: []
    },
    weeklyBudgetRemaining: 0,
    portfolio: { stock_index: 0, bond_index: 0, gold: 0, bitcoin: 0, real_estate: 0, player_companies: new Map() },
    techState: defaultTechState,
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

export function minimalCompany(overrides: Partial<Company> & { id: string }): Company {
    return { ...baseCompany, ...overrides } as Company;
}

/** Minimal MacroState for AI tests. Override with partial for specific tests. */
export function minimalMacro(overrides: Partial<MacroState> = {}): MacroState {
    const regulatoryEnvironment: Record<Industry, number> = {
        ai_ml: 0.5,
        robotics: 0.5,
        biotech: 0.5,
        energy: 0.5,
        finance: 0.5,
        semiconductors: 0.5,
        consumer_tech: 0.5,
        defense: 0.5
    };
    return {
        gdpGrowthRate: 0.025,
        globalGdp: 100e12,
        inflationRate: 0.03,
        interestRate: 0.05,
        unemploymentRate: 0.05,
        debtToGdp: 1,
        laborForce: 160e6,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 },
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
        achievedMilestoneDates: {},
        aggregateHumanityTechAcceleration: 0,
        aggregateHumanityOpenResearch: 0,
        globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } },
        aiProductivityGain: 0,
        energyCostMultiplier: 1,
        techProgressMultiplier: {},
        globalTechProgressPolicyMultiplier: 1.0,
        globalPopulation: 8e9,
        populationGrowthRateMultiplier: 1,
        lifeExpectancy: 75,
        ubiAmount: 0,
        politicalStability: 0.8,
        regulatoryEnvironment,
        activeEvents: [],
        pendingCascades: [],
        policyDecisions: new Map(),
        resolvedPolicyQuestionIds: new Set(),
        pendingPolicyQuestions: [],
        yearsElapsed: 0,
        singularityReached: false,
        lastGdpUpdate: new Date(),
        lastInflationUpdate: new Date(),
        lastUnemploymentUpdate: new Date(),
        lastInterestRateUpdate: new Date(),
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

export function minimalGameState(overrides: Partial<GameState> = {}): GameState {
    return {
        config: {
            maxPlayers: 4,
            aiPlayerCount: 0,
            aiDifficulty: 'medium',
            startDate: new Date('2030-01-01'),
            endCondition: { type: 'lastPlayerStanding' },
            baseTimeRate: 1,
            startingTier: 'small',
            startingCapitalRange: [0, 0],
            startingEmployeeRange: [0, 0],
            initialAssetPrices: {
                stockIndex: 100,
                bondIndex: 100,
                goldPerOz: 2000,
                bitcoinPrice: 50000,
                realEstateIndex: 100
            },
            blackSwanMultiplier: 1,
            inflationVolatilityMultiplier: 1,
            btcPassiveAdoptionDailyK: 0.00042,
            wealthWeight: 0.7,
            humanityWeight: 0.3
        },
        macro: { ...defaultMacro, ...overrides.macro },
        currentDate: new Date('2035-06-01'),
        companies: new Map(),
        events: [],
        eventLog: [],
        proposals: new Map(),
        ...overrides
    } as GameState;
}

export function minimalAiDecisionContext(
    partial: Partial<AIDecisionContext> & Pick<AIDecisionContext, 'company'>
): AIDecisionContext {
    const c = partial.company;
    const nw = c.netWorth ?? 0;
    return {
        company: partial.company,
        macro: partial.macro ?? minimalMacro(),
        gameYear: partial.gameYear ?? 2035,
        difficulty: partial.difficulty ?? 'medium',
        stance: partial.stance ?? partial.company.aiStance ?? DEFAULT_AI_STANCE,
        currentDate: partial.currentDate,
        netWorthRank: partial.netWorthRank ?? 1,
        activeCompanyCount: partial.activeCompanyCount ?? 1,
        leaderNetWorth: partial.leaderNetWorth ?? nw,
        netWorthGapToLeader: partial.netWorthGapToLeader ?? 0
    };
}
