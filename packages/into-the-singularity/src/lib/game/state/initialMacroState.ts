// Initial macro state for new games

import type { GameConfiguration, MacroState } from '$lib/game/types';
import { BTC_AVAILABLE_SUPPLY, ENERGY_THROUGHPUT_BASELINE_TW_PER_DAY } from '$lib/game/constants/gameConstants';
import { TECH_CATEGORIES } from '$lib/game/techTree/techTree';

export function computeInitialWealthBaseline(
    prices: GameConfiguration['initialAssetPrices']
): number {
    const stockWealth = prices.stockIndex * 0.5;
    const bondWealth = prices.bondIndex * 0.3;
    const realEstateWealth = prices.realEstateIndex * 0.8;
    const goldWealth = prices.goldPerOz * 0.2;
    const bitcoinWealth = prices.bitcoinPrice * 0.2;
    const wealthMultiplier = 1_000_000;
    const totalWealth =
        stockWealth + bondWealth + realEstateWealth + goldWealth + bitcoinWealth;
    return totalWealth * wealthMultiplier;
}

export function createInitialMacroState(config: GameConfiguration): MacroState {
    const wealthBaseline = computeInitialWealthBaseline(config.initialAssetPrices);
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
            stockIndex: config.initialAssetPrices.stockIndex,
            bondIndex: config.initialAssetPrices.bondIndex,
            gold: config.initialAssetPrices.goldPerOz,
            bitcoin: config.initialAssetPrices.bitcoinPrice,
            realEstate: config.initialAssetPrices.realEstateIndex
        },
        initialStockIndex: config.initialAssetPrices.stockIndex,
        initialGoldPrice: config.initialAssetPrices.goldPerOz,
        initialBitcoinPrice: config.initialAssetPrices.bitcoinPrice,
        initialRealEstateIndex: config.initialAssetPrices.realEstateIndex,
        marketSentiment: 0.5,
        fearIndex: 20,
        monetaryStandard: 'fiat',
        fiatConfidence: 95,
        bitcoinAdoption: 1,
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        btcDeflationRate: 0,
        cumulativeInflation: 0,
        yearsOnBtcStandard: 0,
        achievedMilestones: [],
        achievedMilestoneDates: {},
        globalAIPopulation: {
            total: 0,
            byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 }
        },
        aiProductivityGain: 0,
        energyCostMultiplier: 1.0,
        techProgressMultiplier: Object.fromEntries(
            TECH_CATEGORIES.map(category => [category, 1.0])
        ),
        globalPopulation: 8_000_000_000,
        populationGrowthRateMultiplier: 1.0,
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
        lastGdpUpdate: new Date(config.startDate),
        lastInflationUpdate: new Date(config.startDate),
        lastUnemploymentUpdate: new Date(config.startDate),
        lastInterestRateUpdate: new Date(config.startDate),
        lastBitcoinAdoptionUpdate: new Date(config.startDate),
        lastBtcSupplyDecay: new Date(config.startDate),
        interestRateHistory: [0.05],
        effectiveInterestRate: 0.05,
        marketStress: 0.0,
        expectedInflation: 0.03,
        expectedInterestRate: 0.05,
        unemploymentHistory: [0.05],
        previousUnemploymentRate: 0.05,
        aggregateWealth: wealthBaseline,
        previousAggregateWealth: wealthBaseline,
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
            goldRealEstate: 0.0,
            bitcoinRealEstate: 0.1
        }
    };
}
