import type { GameConfiguration, MacroState } from '#lib/game/types.js';
import type { Industry } from '#lib/game/types.js';
import type { GlobalAIPopulation } from '#lib/game/types.js';
import { normalizeGameConfiguration } from '#lib/game/state/normalizeGameConfiguration.js';
import {
    BTC_AVAILABLE_SUPPLY,
    CORPORATE_ANNUAL_BASE_FEE,
    CORPORATE_TAX_FLAT_RATE,
    ENERGY_THROUGHPUT_BASELINE_TW_PER_DAY
} from '#lib/game/constants/gameConstants.js';
import { TECH_CATEGORIES } from '#lib/game/techTree/techTree.js';
import { INDUSTRY_IDS } from '#lib/game/constants/index.js';

function computeInitialWealthBaseline(prices: GameConfiguration['initialAssetPrices']): number {
    const stockWealth = prices.stockIndex * 0.5;
    const bondWealth = prices.bondIndex * 0.3;
    const realEstateWealth = prices.realEstateIndex * 0.8;
    const goldWealth = prices.goldPerOz * 0.2;
    const bitcoinWealth = prices.bitcoinPrice * 0.2;
    const wealthMultiplier = 1_000_000;
    const totalWealth = stockWealth + bondWealth + realEstateWealth + goldWealth + bitcoinWealth;
    return totalWealth * wealthMultiplier;
}

function defaultRegulatoryEnvironment(): Record<Industry, number> {
    const value = 0.5;
    return Object.fromEntries(INDUSTRY_IDS.map(ind => [ind, value])) as Record<Industry, number>;
}

function defaultAssetCorrelations(): MacroState['assetCorrelations'] {
    return {
        stockBond: -0.3,
        stockGold: -0.2,
        stockBitcoin: 0.4,
        stockRealEstate: 0.6,
        bondGold: 0.3,
        bondBitcoin: -0.2,
        bondRealEstate: -0.4,
        goldBitcoin: 0.1,
        goldRealEstate: 0.0,
        bitcoinRealEstate: 0.1
    };
}

function defaultGlobalAIPopulation(): GlobalAIPopulation {
    return {
        total: 0,
        byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 }
    };
}

function defaultMacroDates(startDate: Date) {
    const date = new Date(startDate);
    return {
        lastGdpUpdate: date,
        lastInflationUpdate: date,
        lastUnemploymentUpdate: date,
        lastInterestRateUpdate: date,
        lastBtcSupplyDecay: date,
        interestRateHistory: [0.05],
        previousInterestRateForMarketPricing: 0.05,
        effectiveInterestRate: 0.05,
        marketStress: 0.0,
        expectedInflation: 0.03,
        expectedInterestRate: 0.05,
        unemploymentHistory: [0.05],
        previousUnemploymentRate: 0.05
    };
}

export function createInitialMacroState(config: GameConfiguration): MacroState {
    config = normalizeGameConfiguration(config);
    const wealthBaseline = computeInitialWealthBaseline(config.initialAssetPrices);
    const prices = config.initialAssetPrices;
    const dates = defaultMacroDates(config.startDate);

    return {
        gdpGrowthRate: 0.025,
        globalGdp: 100_000_000_000_000,
        energyThroughputTwPerDay: ENERGY_THROUGHPUT_BASELINE_TW_PER_DAY,
        inflationRate: 0.03,
        interestRate: 0.05,
        unemploymentRate: 0.05,
        debtToGdp: 1.0 + Math.random() * 0.2,
        laborForce: 160_000_000,
        assetPrices: {
            stockIndex: prices.stockIndex,
            bondIndex: prices.bondIndex,
            gold: prices.goldPerOz,
            bitcoin: prices.bitcoinPrice,
            realEstate: prices.realEstateIndex
        },
        initialStockIndex: prices.stockIndex,
        initialGoldPrice: prices.goldPerOz,
        initialBitcoinPrice: prices.bitcoinPrice,
        bitcoinAnnualVolatilityBase: config.bitcoinInitialAnnualVolatility,
        bitcoinVolatilityAdoptionReduction: config.bitcoinVolatilityAdoptionReduction,
        initialRealEstateIndex: prices.realEstateIndex,
        marketSentiment: 0.5,
        fearIndex: 20,
        monetaryStandard: 'fiat',
        fiatConfidence: 95,
        bitcoinAdoption: 1,
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        btcDeflationRate: 0,
        cumulativeInflation: 0,
        yearsOnBtcStandard: 0,
        postBtcDriftRegime: {
            enabled: false,
            startAfterYears: 0,
            rampYears: 2,
            transitionYear: 0,
            assetTargetAnnualDrift: {}
        },
        achievedMilestones: [],
        achievedMilestoneDates: {},
        globalAIPopulation: defaultGlobalAIPopulation(),
        aiProductivityGain: 0,
        energyCostMultiplier: 1.0,
        techProgressMultiplier: Object.fromEntries(TECH_CATEGORIES.map(category => [category, 1.0])),
        globalTechProgressPolicyMultiplier: 1.0,
        globalPopulation: 8_000_000_000,
        biologicalHumanPopulation: 8_000_000_000,
        digitalHumanPopulation: 0,
        populationGrowthRateMultiplier: 1.0,
        lifeExpectancy: 75,
        ubiAmount: 0,
        politicalStability: 0.8,
        regulatoryEnvironment: defaultRegulatoryEnvironment(),
        activeEvents: [],
        pendingCascades: [],
        occurredEventIds: [],
        policyDecisions: new Map(),
        policyOutcomeLedger: new Map(),
        resolvedPolicyQuestionIds: new Set(),
        pendingPolicyQuestions: [],
        yearsElapsed: 0,
        singularityReached: false,
        ...dates,
        aggregateWealth: wealthBaseline,
        previousAggregateWealth: wealthBaseline,
        wealthChangeRate: 0,
        assetCorrelations: defaultAssetCorrelations(),
        corporateTaxPolicy: 'flat',
        corporateTaxRateFlat: CORPORATE_TAX_FLAT_RATE,
        corporateAnnualBaseFee: CORPORATE_ANNUAL_BASE_FEE
    };
}
