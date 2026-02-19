// Minimal fixtures for AI tests

import type { Company, GameState } from '$lib/game/types';

const defaultDailyCosts = {
    payroll: 0,
    aiServices: 0,
    infrastructure: 0,
    debtService: 0,
    rdSpend: 0,
    marketingSpend: 0,
    lobbyingSpend: 0,
    total: 0,
};

const defaultTechState = {
    cumulativeRDSpend: 0,
    rdEfficiency: 1,
    milestoneProgress: new Map<string, number>(),
    unlockedMilestones: [] as string[],
    firstMoverBonuses: new Map(),
    rdFocus: null as string | null,
    unlockedPatents: [],
    patentProgress: new Map(),
};

const defaultMacro = {
    singularityReached: false,
    achievedMilestones: [] as string[],
    politicalStability: 50,
    regulatoryEnvironment: {} as Record<string, number>,
    bitcoinAdoption: 0,
    marketSentiment: 0.5,
    assetPrices: { stockIndex: 100, bondIndex: 100, goldPerOz: 2000, bitcoin: 50000, realEstateIndex: 100 },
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
        lobbyingPercent: 0,
        engineeringPercent: 0,
        manufacturingPercent: 0,
        reservePercent: 0,
        aiPayrollPercent: 0,
        hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
        investmentOrders: [],
        loanRequest: 0,
        loanRepayment: 0,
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
        excessiveLobbying: 0,
        crisisProfiteering: 0,
    },
    timeVote: 1,
};

export function minimalCompany(overrides: Partial<Company> & { id: string }): Company {
    return { ...baseCompany, ...overrides } as Company;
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
            startingTier: 'seed',
            startingCapitalRange: [0, 0],
            startingEmployeeRange: [0, 0],
            initialAssetPrices: { stockIndex: 100, bondIndex: 100, goldPerOz: 2000, bitcoinPrice: 50000, realEstateIndex: 100 },
            blackSwanMultiplier: 1,
            wealthWeight: 0.7,
            humanityWeight: 0.3,
        },
        macro: { ...defaultMacro, ...overrides.macro },
        currentDate: new Date('2035-06-01'),
        companies: new Map(),
        events: [],
        eventLog: [],
        proposals: new Map(),
        ...overrides,
    } as GameState;
}
