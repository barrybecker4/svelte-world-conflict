import type {
    Alliance,
    Company,
    GameState,
    MacroHistoryEntry,
    MacroHistorySnapshot,
    MacroState,
    Proposal
} from '$lib/game/types';
import {
    DEFAULT_BITCOIN_INITIAL_ANNUAL_VOLATILITY,
    DEFAULT_BITCOIN_VOLATILITY_ADOPTION_REDUCTION
} from '$lib/game/constants';

export const BASE_ASSET_PRICES = {
    stockIndex: 100,
    bondIndex: 100,
    gold: 100,
    bitcoin: 100,
    realEstate: 100
};

export function createMacroHistorySnapshot(overrides: Partial<MacroHistorySnapshot> = {}): MacroHistorySnapshot {
    return {
        gdpGrowthRate: 0.03,
        globalGdp: 100_000_000_000_000,
        inflationRate: 0.03,
        unemploymentRate: 0.05,
        interestRate: 0.05,
        debtToGdp: 1.0,
        marketSentiment: 0.5,
        bitcoinAdoption: 10,
        fiatConfidence: 80,
        btcDeflationRate: 0,
        aiWorkforcePercentage: 0.1,
        aiProductivityGain: 0,
        assetPrices: { ...BASE_ASSET_PRICES },
        companySharePrices: {},
        ...overrides
    };
}

export function createMacroHistoryEntry(date: Date, indicators: Partial<MacroHistorySnapshot> = {}): MacroHistoryEntry {
    return {
        date,
        indicators: createMacroHistorySnapshot(indicators)
    };
}

export function createMacroState(overrides: Partial<MacroState> = {}): MacroState {
    return {
        gdpGrowthRate: 0.025,
        globalGdp: 100_000_000_000_000,
        inflationRate: 0.03,
        interestRate: 0.05,
        unemploymentRate: 0.05,
        debtToGdp: 1.0,
        laborForce: 160_000_000,
        assetPrices: { ...BASE_ASSET_PRICES },
        marketSentiment: 0.5,
        fearIndex: 20,
        monetaryStandard: 'fiat',
        fiatConfidence: 80,
        bitcoinAdoption: 10,
        btcCirculatingSupply: 19_500_000,
        btcDeflationRate: 0,
        cumulativeInflation: 0,
        yearsOnBtcStandard: 0,
        achievedMilestones: [],
        achievedMilestoneDates: {},
        aggregateHumanityTechAcceleration: 0,
        aggregateHumanityOpenResearch: 0,
        globalAIPopulation: {
            total: 0,
            byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 }
        },
        aiProductivityGain: 0,
        energyCostMultiplier: 1,
        techProgressMultiplier: {},
        globalTechProgressPolicyMultiplier: 1.0,
        globalPopulation: 8_000_000_000,
        lifeExpectancy: 75,
        ubiAmount: 0,
        politicalStability: 80,
        regulatoryEnvironment: {
            ai_ml: 0.5,
            biotech: 0.5,
            robotics: 0.5,
            semiconductors: 0.5,
            energy: 0.5,
            consumer_tech: 0.5,
            defense: 0.5,
            finance: 0.5
        },
        activeEvents: [],
        pendingCascades: [],
        occurredEventIds: [],
        policyDecisions: new Map(),
        resolvedPolicyQuestionIds: new Set(),
        pendingPolicyQuestions: [],
        yearsElapsed: 0,
        singularityReached: false,
        interestRateHistory: [0.03],
        effectiveInterestRate: 0.03,
        marketStress: 0,
        expectedInflation: 0.03,
        expectedInterestRate: 0.05,
        unemploymentHistory: [0.05],
        previousUnemploymentRate: 0.05,
        aggregateWealth: 0,
        previousAggregateWealth: 0,
        wealthChangeRate: 0,
        assetCorrelations: {
            stockBond: -0.3,
            stockGold: -0.2,
            stockBitcoin: 0.4,
            stockRealEstate: 0.6,
            bondGold: 0.3,
            bondBitcoin: -0.2,
            bondRealEstate: -0.4,
            goldBitcoin: 0.1,
            goldRealEstate: 0.1,
            bitcoinRealEstate: 0.1
        },
        ...overrides
    };
}

export function createGameState(macro: MacroState, overrides: Partial<GameState> = {}): GameState {
    return {
        config: {
            maxPlayers: 4,
            aiPlayerCount: 0,
            aiDifficulty: 'medium',
            startDate: new Date('2026-01-01'),
            endCondition: { type: 'endYear', year: 2036 },
            baseTimeRate: 1,
            startingTier: 'small',
            startingCapitalRange: [1_000_000, 2_000_000],
            startingEmployeeRange: [5, 10],
            initialAssetPrices: {
                stockIndex: 100,
                bondIndex: 100,
                goldPerOz: 2_000,
                bitcoinPrice: 100_000,
                realEstateIndex: 100
            },
            blackSwanMultiplier: 1,
            inflationVolatilityMultiplier: 1,
            btcPassiveAdoptionDailyK: 0.00042,
            bitcoinInitialAnnualVolatility: DEFAULT_BITCOIN_INITIAL_ANNUAL_VOLATILITY,
            bitcoinVolatilityAdoptionReduction: DEFAULT_BITCOIN_VOLATILITY_ADOPTION_REDUCTION,
            wealthWeight: 0.7,
            humanityWeight: 0.3
        },
        macro,
        companies: new Map<string, Company>(),
        events: [],
        eventLog: [],
        proposals: new Map<string, Proposal>(),
        alliances: [] as Alliance[],
        techMilestones: [],
        currentDate: new Date('2026-01-01'),
        tickCount: 0,
        timeControl: {
            baseRate: 1,
            playerVotes: new Map(),
            calculateActualRate: () => 1,
            setPlayerVote: () => undefined,
            removePlayerVote: () => undefined,
            getDaysToProcess: () => 0
        },
        macroHistory: [],
        ...overrides
    };
}
