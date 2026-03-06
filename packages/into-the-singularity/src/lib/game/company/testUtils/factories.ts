import type {
    Alliance,
    Company,
    CompanyTechState,
    DailyCosts,
    GameState,
    HumanityMetrics,
    Industry,
    MacroState,
    WeeklyBudget
} from '$lib/game/types';
import { createEmptyPortfolio } from '$lib/game/market/investments';

export function makeDailyCosts(overrides: Partial<DailyCosts> = {}): DailyCosts {
    return {
        payroll: 0,
        aiServices: 0,
        infrastructure: 0,
        debtService: 0,
        rdSpend: 0,
        marketingSpend: 0,
        total: 0,
        ...overrides
    };
}

export function makeWeeklyBudget(overrides: Partial<WeeklyBudget> = {}): WeeklyBudget {
    return {
        rdPercent: 20,
        marketingPercent: 15,
        engineeringPercent: 0,
        manufacturingPercent: 0,
        aiPayrollPercent: 0,
        hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
        investmentOrders: [],
        loanRequest: 0,
        loanRepayment: 0,
        stockBuybackAmount: 0,
        ...overrides
    };
}

export function makeTechState(overrides: Partial<CompanyTechState> = {}): CompanyTechState {
    return {
        cumulativeRDSpend: 0,
        rdEfficiency: 1,
        milestoneProgress: new Map(),
        unlockedMilestones: [],
        firstMoverBonuses: new Map(),
        rdFocus: null,
        licensedMilestones: new Map(),
        unlockedPatents: [],
        patentProgress: new Map(),
        ...overrides
    };
}

export function makeHumanityMetrics(
    overrides: Partial<HumanityMetrics> = {}
): HumanityMetrics {
    return {
        techAcceleration: 0,
        jobsCreatedNet: 0,
        ubiContributions: 0,
        openResearch: 0,
        crisisMitigation: 0,
        survivalBonus: 0,
        massLayoffs: 0,
        workerExploitation: 0,
        crisisProfiteering: 0,
        ...overrides
    };
}

export function makeCompany(
    overrides: Partial<Company> & { industry?: Industry } = {}
): Company {
    return {
        id: 'c1',
        name: 'Test Co',
        founderId: 'p1',
        industry: overrides.industry ?? 'ai_ml',
        location: 'san_francisco',
        status: 'active',
        cash: 1e6,
        creditLine: 0,
        creditUsed: 0,
        totalDebt: 0,
        dailyRevenue: 0,
        dailyCosts: makeDailyCosts(),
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
        weeklyBudget: makeWeeklyBudget(),
        weeklyBudgetRemaining: 100_000,
        portfolio: createEmptyPortfolio(),
        techState: makeTechState(),
        humanityMetrics: makeHumanityMetrics(),
        timeVote: 1,
        ...overrides
    };
}

export function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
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
        occurredEventIds: [],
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

export function makeAlliance(overrides: Partial<Alliance> = {}): Alliance {
    return {
        id: 'all1',
        members: ['c1', 'c2'],
        createdAt: new Date(),
        expiresAt: null,
        sharedResearch: false,
        nonAggression: false,
        tradeBenefits: false,
        ...overrides
    };
}

export function makeGameState(alliances: Alliance[] = []): GameState {
    return {
        macro: makeMacro(),
        config: {} as GameState['config'],
        companies: new Map(),
        events: [],
        eventLog: [],
        proposals: new Map(),
        alliances,
        techMilestones: [],
        currentDate: new Date(),
        tickCount: 0,
        timeControl: {} as GameState['timeControl'],
        macroHistory: []
    };
}
