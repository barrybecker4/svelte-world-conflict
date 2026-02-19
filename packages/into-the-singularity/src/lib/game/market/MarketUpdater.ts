// Market price simulation and updates

import type { MacroState } from '$lib/game/types';
import { BLACK_SWAN_EVENTS } from '$lib/game/events/eventCatalog';
import type { TradableAsset } from '$lib/game/types/events';
import { calculateAIWorkforcePercentage } from '$lib/game/macro/macroIndicators';
import { EXTERNAL_BTC_HOLDING_FRACTION, BTC_AVAILABLE_SUPPLY } from '$lib/game/constants/gameConstants';

export type { TradableAsset };

/**
 * Calculate ongoing return modifiers from active events
 * Severe long-duration events apply additional daily return penalties
 */
function getEventReturnModifiers(asset: TradableAsset, macro: MacroState, currentDate: Date): number {
    let modifier = 0;

    for (const activeEvent of macro.activeEvents) {
        // Skip instant events
        if (activeEvent.endDate === null) continue;

        // Skip expired events
        if (activeEvent.endDate <= currentDate) continue;

        // Look up the event definition to get metadata
        const eventDef = BLACK_SWAN_EVENTS.find(e => e.id === activeEvent.id);
        if (!eventDef) continue;

        // Only apply ongoing modifiers for severe events (severity 3-5) that last > 1 month
        if (eventDef.severity < 3) continue;

        // Check if this event affects the asset using metadata
        if (eventDef.assetsAffected && eventDef.assetsAffected.includes(asset)) {
            // Apply daily return penalty based on severity
            // Severity 5: -0.02% daily (-7.3% annual) - major crisis
            // Severity 4: -0.015% daily (-5.48% annual) - significant crisis
            // Severity 3: -0.01% daily (-3.65% annual) - moderate crisis
            const dailyPenalty = eventDef.severity === 5 ? -0.0002 : eventDef.severity === 4 ? -0.00015 : -0.0001;
            modifier += dailyPenalty;
        }
    }

    return modifier;
}

interface AssetConfig {
    name: string;
    volatility: number;
    baseReturn: number | ((macro: MacroState) => number);
    drivers: string[];
}

const ASSET_CONFIGS: Record<TradableAsset, AssetConfig> = {
    stock_index: {
        name: 'Global Stock Index',
        volatility: 0.15, // Annual volatility
        baseReturn: macro => macro.inflationRate + 0.06, // 6% above inflation
        drivers: ['gdp_growth', 'interest_rates', 'sentiment', 'ai_productivity']
    },
    bond_index: {
        name: 'Bond Index',
        volatility: 0.05, // Annual volatility
        baseReturn: macro => macro.interestRate, // Yield matches fed rate
        drivers: ['interest_rates', 'inflation', 'credit_risk']
    },
    gold: {
        name: 'Gold',
        volatility: 0.12, // Annual volatility
        baseReturn: macro => macro.inflationRate + 0.01, // Slightly above inflation
        drivers: ['inflation', 'fear', 'fiat_confidence', 'real_rates']
    },
    bitcoin: {
        name: 'Bitcoin',
        volatility: 0.6, // Annual volatility, decreases with adoption
        baseReturn: macro => macro.inflationRate + 0.01, // Slightly above inflation; adoption adds further upside
        drivers: ['adoption', 'fiat_confidence', 'regulatory', 'halving_cycle', 'ai_productivity']
    },
    real_estate: {
        name: 'Real Estate Index',
        volatility: 0.08, // Annual volatility
        baseReturn: macro => macro.inflationRate + 0.02, // 2% above inflation
        drivers: ['interest_rates', 'population', 'income_growth', 'btc_standard']
    }
};

// Track previous interest rate for bond price inverse correlation
let previousInterestRate: number | null = null;

/** Bitcoin halving years - block rewards halve ~every 4 years. Effect diminishes over time. */
const HALVING_YEARS = [2024, 2028, 2032, 2036, 2040, 2044];
const BASE_HALVING_BOOST = 0.2; // 20% annual return boost in first cycle post-halving

/** Scarcity premium: Bitcoin gains long-term value vs gold as supply becomes more scarce. */
const SCARCITY_PREMIUM_CAP = 0.08; // Max 8% annual

/** AI agents prefer Bitcoin (digital, L2) over gold/stablecoins. Scale by AI workforce share. */
const AI_DEMAND_PREMIUM_CAP = 0.08; // Max ~8% annual when AI is 100% of workforce

/** Utilization (share of allocable BTC held by game companies) above which daily return premium kicks in. */
const BTC_SCARCITY_THRESHOLD = 0.2;
/** Max contribution of the base quadratic scarcity term at 100% utilization (annual return premium). */
const BTC_SCARCITY_STRENGTH = 0.85;
/** Utilization above which an extra steep term is added so price rises faster as supply nears exhaustion. */
const BTC_SCARCITY_HIGH_UTIL = 0.8;

/**
 * Annual return premium from utilization scarcity. Exported for testing.
 * Price rises smoothly as game companies buy up allocable supply; steeper above 80% utilization.
 */
export function getBtcScarcityUtilizationPremium(utilization: number): number {
    const excessUtil = Math.max(0, (utilization - BTC_SCARCITY_THRESHOLD) / (1 - BTC_SCARCITY_THRESHOLD));
    let premium = BTC_SCARCITY_STRENGTH * excessUtil * excessUtil;
    if (utilization > BTC_SCARCITY_HIGH_UTIL) {
        const highExcess = (utilization - BTC_SCARCITY_HIGH_UTIL) / (1 - BTC_SCARCITY_HIGH_UTIL);
        premium += 0.4 * highExcess * highExcess;
    }
    return Math.min(1, premium);
}

/** Fat-tail: gold/bitcoin can have rare large moves. */
const TAIL_EVENT_PROBABILITY = 0.001; // 0.1% per day
const TAIL_EVENT_MAGNITUDE = 3; // 3x normal shock
const VOLATILITY_CLUSTER_DAYS = 7; // Elevated vol after large move
const LARGE_MOVE_VOL_MULTIPLIER = 2; // |shock| > this * dailyVol = large move
const CLUSTER_VOL_MULTIPLIER = 1.5; // Volatility multiplier when in cluster

/** Stock bubble/burst: track momentum, amplify in bubble, burst with probability. */
const STOCK_MOMENTUM_DAYS = 90;
const BUBBLE_RISK_THRESHOLD = 0.7;
const BUBBLE_AMPLIFY_FACTOR = 1.3; // Amplify positive returns when in bubble
const BURST_DAILY_PROBABILITY = 0.01; // 1% per day when bubbleRisk > threshold
const BURST_MIN = -0.25;
const BURST_MAX = -0.15;
const POST_BURST_MEAN_REVERSION = -0.02; // Extra drag for 30 days after burst
const POST_BURST_DAYS = 30;

/** Stock index below this fraction of inflation-adjusted baseline is "depressed" and gets recovery pull. */
const STOCK_DEPRESSED_THRESHOLD = 0.2;
/** Max extra annual return from depressed-stock recovery when price is at zero relative to baseline. */
const STOCK_RECOVERY_MAX_ANNUAL = 0.12;
/** Apply post-burst drag only when stock index is above this fraction of baseline; skip when already depressed. */
const STOCK_POST_BURST_DRAG_MIN_RATIO = 0.3;
/** Active event IDs for which stock recovery is disabled (total collapse / extinction). */
const TOTAL_COLLAPSE_EVENT_IDS = new Set(['nuclear_war_extinction', 'humanity_wipeout', 'nuclear_war_collapse']);

/** Minimum annual return premium above inflation for stocks when not in total collapse. */
const MIN_STOCK_EXPECTED_ANNUAL_PREMIUM = 0.01;

/**
 * Apply minimum expected annual return floor for stocks when not in total collapse.
 * Exported for unit tests.
 */
export function applyStockExpectedReturnFloor(expectedReturn: number, macro: MacroState): number {
    if (macro.activeEvents.some(e => TOTAL_COLLAPSE_EVENT_IDS.has(e.id))) return expectedReturn;
    return Math.max(expectedReturn, macro.inflationRate + MIN_STOCK_EXPECTED_ANNUAL_PREMIUM);
}

/**
 * Daily return contribution from depressed-stock recovery (0 when not depressed or in total collapse).
 * Exported for unit tests.
 */
export function getStockRecoveryDailyReturn(macro: MacroState, currentPrice: number): number {
    const baseline = (macro.initialStockIndex ?? 5000) * (1 + macro.cumulativeInflation);
    const priceRatio = baseline > 0 ? currentPrice / baseline : 0;
    if (priceRatio >= STOCK_DEPRESSED_THRESHOLD) return 0;
    if (macro.activeEvents.some(e => TOTAL_COLLAPSE_EVENT_IDS.has(e.id))) return 0;
    const recoveryAnnual = STOCK_RECOVERY_MAX_ANNUAL * (1 - priceRatio / STOCK_DEPRESSED_THRESHOLD);
    return recoveryAnnual / 365;
}

/**
 * Map TradableAsset keys to camelCase property names in assetPrices
 */
function getAssetPriceKey(asset: TradableAsset): keyof MacroState['assetPrices'] {
    const mapping: Record<TradableAsset, keyof MacroState['assetPrices']> = {
        stock_index: 'stockIndex',
        bond_index: 'bondIndex',
        gold: 'gold',
        bitcoin: 'bitcoin',
        real_estate: 'realEstate'
    };
    return mapping[asset];
}

/**
 * Generate a normally distributed random number (Box-Muller transform)
 */
function normalRandom(): number {
    // Use Box-Muller transform for normal distribution
    const u1 = Math.random();
    const u2 = Math.random();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

const CORRELATION_KEYS = [
    'stockBond',
    'stockGold',
    'stockBitcoin',
    'stockRealEstate',
    'bondGold',
    'bondBitcoin',
    'bondRealEstate',
    'goldBitcoin',
    'goldRealEstate',
    'bitcoinRealEstate'
] as const;

const BASELINE_CORRELATIONS: Record<(typeof CORRELATION_KEYS)[number], number> = {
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

const CRISIS_CORRELATIONS: Record<(typeof CORRELATION_KEYS)[number], number> = {
    stockBond: 0.5,
    stockGold: 0.3,
    stockBitcoin: 0.6,
    stockRealEstate: 0.7,
    bondGold: 0.5,
    bondBitcoin: 0.2,
    bondRealEstate: 0.3,
    goldBitcoin: 0.4,
    goldRealEstate: 0.2,
    bitcoinRealEstate: 0.3
};

/**
 * Update dynamic asset correlations based on market stress
 * During crises, correlations increase (everything falls together)
 * During calm periods, correlations return to baseline
 */
function updateAssetCorrelations(macro: MacroState): void {
    const stress = macro.marketStress;
    const fear = macro.fearIndex / 100;
    const combinedStress = Math.min(1.0, stress * 0.6 + fear * 0.4);

    for (const key of CORRELATION_KEYS) {
        const interpolated =
            BASELINE_CORRELATIONS[key] + (CRISIS_CORRELATIONS[key] - BASELINE_CORRELATIONS[key]) * combinedStress;
        macro.assetCorrelations[key] = Math.max(-1, Math.min(1, interpolated));
    }
}

/**
 * Get correlation between two assets
 */
function getAssetCorrelation(asset1: TradableAsset, asset2: TradableAsset, macro: MacroState): number {
    // Create sorted pair key to look up correlation
    const assets = [asset1, asset2].sort();
    const key = `${assets[0]}_${assets[1]}`;

    // Map asset pairs to correlation keys
    const correlationMap: Record<string, keyof MacroState['assetCorrelations']> = {
        bond_index_stock_index: 'stockBond',
        gold_stock_index: 'stockGold',
        bitcoin_stock_index: 'stockBitcoin',
        real_estate_stock_index: 'stockRealEstate',
        bond_index_gold: 'bondGold',
        bitcoin_bond_index: 'bondBitcoin',
        bond_index_real_estate: 'bondRealEstate',
        bitcoin_gold: 'goldBitcoin',
        gold_real_estate: 'goldRealEstate',
        bitcoin_real_estate: 'bitcoinRealEstate'
    };

    const correlationKey = correlationMap[key];
    if (correlationKey) {
        return macro.assetCorrelations[correlationKey];
    }

    // Default to zero correlation if pair not found
    return 0;
}

/**
 * Generate correlated random shocks for assets
 * Uses Cholesky decomposition approach (simplified for 2-asset case)
 *
 * @param asset - The asset to generate shock for
 * @param referenceAsset - The reference asset (stocks) to correlate with
 * @param referenceShock - Normalized random shock for reference asset (from normalRandom())
 * @param correlation - Correlation coefficient between assets
 * @param volatility - Daily volatility for this asset
 */
function generateCorrelatedShock(
    asset: TradableAsset,
    referenceAsset: TradableAsset | null,
    referenceShock: number | null,
    correlation: number,
    volatility: number
): number {
    // If no reference asset, return independent shock
    if (!referenceAsset || referenceShock === null) {
        return normalRandom() * volatility;
    }

    // Generate independent random component (normalized)
    const independentComponent = normalRandom();

    // Generate correlated shock: Z = ρ * X + sqrt(1 - ρ²) * Y
    // where X is the normalized reference shock, Y is normalized independent component, ρ is correlation
    // Then scale by this asset's volatility
    const correlatedShock =
        correlation * referenceShock + Math.sqrt(Math.max(0, 1 - correlation * correlation)) * independentComponent;

    return correlatedShock * volatility;
}

function calculateStockReturnAdjustment(macro: MacroState): number {
    const unemploymentChange = macro.unemploymentRate - macro.previousUnemploymentRate;
    const unemploymentTrend = unemploymentChange > 0.001 ? 1 : unemploymentChange < -0.001 ? -1 : 0;
    let unemploymentImpact = 0;
    if (unemploymentTrend === 1 && macro.unemploymentRate < 0.06) {
        unemploymentImpact = 0.15;
    } else if (macro.unemploymentRate > 0.08) {
        unemploymentImpact = -(macro.unemploymentRate - 0.05) * 0.5;
    } else if (unemploymentTrend === -1) {
        unemploymentImpact = 0.1;
    }
    return (
        macro.gdpGrowthRate * 0.8 +
        -macro.interestRate * 0.5 +
        -Math.max(0, macro.inflationRate - 0.03) * 0.4 +
        (macro.marketSentiment - 0.5) * 0.12 +
        macro.aiProductivityGain * 0.03 +
        -(macro.expectedInterestRate - macro.interestRate) * 0.3 +
        unemploymentImpact
    );
}

function calculateBondReturnAdjustment(macro: MacroState): number {
    const normalizedFear = macro.fearIndex / 100;
    const normalizedStability = macro.politicalStability / 100;
    return -macro.inflationRate * 0.3 + (1 - normalizedStability) * 0.01 + -normalizedFear * 0.15;
}

function calculateGoldReturnAdjustment(macro: MacroState, currentPrice: number): number {
    const realRate = macro.interestRate - macro.inflationRate;
    const normalizedFear = macro.fearIndex / 100;
    const raw =
        normalizedFear * 0.2 +
        (1 - macro.fiatConfidence / 100) * 0.1 +
        -realRate * 0.1 +
        (macro.fiatConfidence < 50 ? 0.05 : 0);
    const goldBaseline = 2800;
    const inflationAdjusted = goldBaseline * (1 + macro.cumulativeInflation);
    const priceRatio = currentPrice / inflationAdjusted;
    const meanReversion = priceRatio > 3 ? Math.max(-0.15, -0.05 * (priceRatio - 3)) : 0;
    return Math.max(-0.1, Math.min(0.15, raw + meanReversion));
}

/**
 * Compute Bitcoin halving cycle boost. Strongest 12-18 months post-halving, tapers by year 3-4.
 * Effect diminishes with each halving (index 0, 1, 2...).
 */
function getHalvingCycleBoost(gameYear: number): number {
    let lastHalvingYear = HALVING_YEARS[0];
    let halvingIndex = 0;
    for (let i = 0; i < HALVING_YEARS.length; i++) {
        if (HALVING_YEARS[i] <= gameYear) {
            lastHalvingYear = HALVING_YEARS[i];
            halvingIndex = i;
        } else break;
    }
    const yearsSinceHalving = gameYear - lastHalvingYear;
    if (yearsSinceHalving > 4) return 0; // Beyond cycle
    // Peak boost in year 1-1.5, taper by year 3-4
    const cyclePhase =
        yearsSinceHalving < 1.5 ? 0.8 + yearsSinceHalving * 0.2 : Math.max(0, 1.2 - yearsSinceHalving * 0.35);
    const diminishingFactor = 1 / (1 + halvingIndex * 0.25);
    return BASE_HALVING_BOOST * Math.max(0, cyclePhase) * diminishingFactor;
}

/** Wealth-share anchor: pull BTC price toward adoption-implied target. Max ~7.5% annual. */
const WEALTH_SHARE_ANCHOR_STRENGTH = 0.045;

function calculateBitcoinReturnAdjustment(macro: MacroState, currentPrice: number, gameYear: number): number {
    const adoptionFactor = macro.bitcoinAdoption / 100;
    const btcRealRate = macro.interestRate - macro.inflationRate;
    const normalizedFear = macro.fearIndex / 100;
    const goldLike = normalizedFear * 0.15 + (1 - macro.fiatConfidence / 100) * 0.1 + -btcRealRate * 0.08;
    const techLike =
        macro.gdpGrowthRate * 0.25 + (macro.marketSentiment - 0.5) * 0.08 + macro.aiProductivityGain * 0.03;
    const goldWeight =
        macro.fearIndex > 60 || macro.marketSentiment < 0.4
            ? 0.7
            : macro.fearIndex < 30 && macro.marketSentiment > 0.6
              ? 0.3
              : 0.5;
    const hybrid = goldLike * goldWeight + techLike * (1 - goldWeight);
    const adoptionComponent = adoptionFactor * 0.1;
    const halvingBoost = getHalvingCycleBoost(gameYear);
    const yearsForScarcity = macro.yearsElapsed + macro.yearsOnBtcStandard;
    const scarcityPremium =
        Math.min(SCARCITY_PREMIUM_CAP, 0.01 * Math.sqrt(yearsForScarcity)) * (0.5 + adoptionFactor * 0.5);
    // Adoption scarcity: fixed supply, more demand as adoption grows
    const adoptionScarcityPremium = adoptionFactor * adoptionFactor * 0.06;
    const aiWorkforcePct = calculateAIWorkforcePercentage(macro);
    const aiDemandPremium = Math.pow(aiWorkforcePct, 0.7) * AI_DEMAND_PREMIUM_CAP;
    const btcBaseline = 100000;
    const btcInflationAdjusted = btcBaseline * (1 + macro.cumulativeInflation);
    const btcPriceRatio = currentPrice / btcInflationAdjusted;
    const btcMeanReversion = btcPriceRatio > 5 ? Math.max(-0.2, -0.04 * (btcPriceRatio - 5)) : 0;

    // Wealth-share anchor: adoption% of global wealth should be in BTC; fixed/shrinking supply => price rises
    let wealthShareAnchor = 0;
    const globalWealth = (macro.globalGdp ?? 100_000_000_000_000) * 4;
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    if (adoptionFactor > 0.001 && supply > 0) {
        const targetMarketCap = globalWealth * adoptionFactor;
        const targetPrice = targetMarketCap / supply;
        if (targetPrice > 0) {
            const deviation = (targetPrice - currentPrice) / targetPrice;
            wealthShareAnchor = Math.max(-0.05, Math.min(0.05, WEALTH_SHARE_ANCHOR_STRENGTH * deviation));
        }
    }

    // Supply-demand scarcity: price rises smoothly as game companies buy up allocable supply
    const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    const utilization = maxGameHoldings > 0 ? (macro.companyBtcHoldings ?? 0) / maxGameHoldings : 0;
    const scarcityUtilizationPremium = getBtcScarcityUtilizationPremium(utilization);

    return Math.max(
        -0.15,
        Math.min(
            0.5,
            hybrid +
                adoptionComponent +
                halvingBoost +
                scarcityPremium +
                adoptionScarcityPremium +
                aiDemandPremium +
                btcMeanReversion +
                wealthShareAnchor +
                scarcityUtilizationPremium
        )
    );
}

function calculateRealEstateReturnAdjustment(macro: MacroState): number {
    const btcPenalty = macro.monetaryStandard === 'bitcoin' ? -0.05 : 0;
    return (
        -macro.interestRate * 0.6 +
        -Math.max(0, macro.interestRate - 0.05) * 0.2 +
        (macro.globalPopulation / 8_000_000_000 - 1) * 0.015 +
        macro.gdpGrowthRate * 0.2 +
        btcPenalty
    );
}

/**
 * Get the aggregate structural regime multiplier for an asset from active regime shifts.
 * Returns additive annual return modifier (e.g. -0.02 = -2%).
 */
function getStructuralRegimeMultiplier(asset: TradableAsset, macro: MacroState): number {
    const shifts = macro.structuralRegimeShifts;
    if (!shifts || Object.keys(shifts).length === 0) return 0;
    let total = 0;
    for (const entry of Object.values(shifts)) {
        const mult = entry.assetMultipliers[asset];
        if (mult !== undefined && mult !== null) {
            total += mult;
        }
    }
    return total;
}

/**
 * Decay and remove expired structural regime shifts. Call once per game year.
 */
export function decayStructuralRegimeShifts(macro: MacroState): void {
    const shifts = macro.structuralRegimeShifts;
    if (!shifts) return;
    for (const key of Object.keys(shifts)) {
        const entry = shifts[key];
        entry.remainingYears -= 1;
        if (entry.remainingYears <= 0) {
            delete shifts[key];
        } else {
            for (const asset of Object.keys(entry.assetMultipliers) as TradableAsset[]) {
                const current = entry.assetMultipliers[asset];
                if (current !== undefined) {
                    entry.assetMultipliers[asset] = current * (1 - entry.decayRate);
                }
            }
        }
    }
}

function calculateExpectedReturn(
    asset: TradableAsset,
    macro: MacroState,
    currentPrice: number,
    gameDate: Date
): number {
    const config = ASSET_CONFIGS[asset];
    const baseReturn = typeof config.baseReturn === 'function' ? config.baseReturn(macro) : config.baseReturn;
    let adjustment = 0;
    switch (asset) {
        case 'stock_index':
            adjustment = calculateStockReturnAdjustment(macro);
            break;
        case 'bond_index':
            adjustment = calculateBondReturnAdjustment(macro);
            break;
        case 'gold':
            adjustment = calculateGoldReturnAdjustment(macro, currentPrice);
            break;
        case 'bitcoin':
            adjustment = calculateBitcoinReturnAdjustment(macro, currentPrice, gameDate.getFullYear());
            break;
        case 'real_estate':
            adjustment = calculateRealEstateReturnAdjustment(macro);
            break;
    }
    const regimeMultiplier = getStructuralRegimeMultiplier(asset, macro);
    return baseReturn + adjustment + regimeMultiplier;
}

/**
 * Update market prices for all assets
 * Called daily in simulation
 */
export function updateMarketPrices(macro: MacroState, currentDate?: Date): void {
    // Use provided date or current date as fallback
    const now = currentDate || new Date();
    const assets: TradableAsset[] = ['stock_index', 'bond_index', 'gold', 'bitcoin', 'real_estate'];

    // Track interest rate change for bond price inverse correlation
    const interestRateChange = previousInterestRate !== null ? macro.interestRate - previousInterestRate : 0;
    previousInterestRate = macro.interestRate;

    // Bond duration factor (average bond maturity in years)
    // Higher duration = more price sensitivity to rate changes
    const bondDuration = 7; // 7-year average duration

    // Correlation breakdown mechanism: detect stress conditions
    // fearIndex is 0-100 scale, so check > 70 (not 0.7)
    // When fearIndex > 70 AND inflationRate > 0.06: stocks and bonds can fall together
    const isCorrelationBreakdown = macro.fearIndex > 70 && macro.inflationRate > 0.06;
    // Normalize fearIndex to 0-1 for stress calculation
    const normalizedFear = macro.fearIndex / 100;
    macro.marketStress = isCorrelationBreakdown
        ? Math.min(1.0, normalizedFear * 0.8 + (macro.inflationRate - 0.06) * 5)
        : 0;

    // Update dynamic correlations based on current market stress
    updateAssetCorrelations(macro);

    // Calculate correlation breakdown shock if applicable (daily decimal, ~-7% to -18% annualized)
    const correlationShock = isCorrelationBreakdown ? -(0.0002 + Math.random() * 0.0003) : 0;

    // Generate reference shock for stocks (most liquid and influential asset)
    // Other assets will be correlated to this
    const stockConfig = ASSET_CONFIGS.stock_index;
    let stockAnnualVolatility = stockConfig.volatility;
    const stockDailyVolatility = stockAnnualVolatility / Math.sqrt(365);
    const stockReferenceShock = normalRandom(); // Independent shock for stocks

    for (const asset of assets) {
        const config = ASSET_CONFIGS[asset];
        const priceKey = getAssetPriceKey(asset);
        const currentPrice = macro.assetPrices[priceKey] || 0;

        if (currentPrice <= 0) continue; // Skip if price not initialized

        // Stock bubble/burst: update history and compute bubble risk
        if (asset === 'stock_index') {
            const history = macro.stockIndexHistory ?? [];
            history.push(currentPrice);
            if (history.length > STOCK_MOMENTUM_DAYS) history.shift();
            macro.stockIndexHistory = history;

            if (history.length >= STOCK_MOMENTUM_DAYS) {
                const oldPrice = history[0];
                const momentum = (currentPrice - oldPrice) / oldPrice;
                const sentimentContrib = Math.max(0, (macro.marketSentiment - 0.5) * 2);
                const gdpContrib = Math.max(0, macro.gdpGrowthRate * 10);
                macro.bubbleRiskIndex = Math.min(1, (momentum * 2 + sentimentContrib + gdpContrib) / 3);
            } else {
                macro.bubbleRiskIndex = 0;
            }
            if ((macro.postBurstRecoveryDays ?? 0) > 0) {
                macro.postBurstRecoveryDays = (macro.postBurstRecoveryDays ?? 0) - 1;
            }
        }

        // Calculate expected annual return
        let expectedReturn = calculateExpectedReturn(asset, macro, currentPrice, now);

        // Stocks: enforce minimum long-term drift above inflation when not in total collapse
        if (asset === 'stock_index') {
            expectedReturn = applyStockExpectedReturnFloor(expectedReturn, macro);
        }

        // Convert annual return to daily return
        let dailyReturn = expectedReturn / 365;

        // Stock bubble: amplify positive returns when bubbleRisk high; post-burst mean reversion; depressed recovery
        let burstMultiplier = 1;
        if (asset === 'stock_index') {
            const baseline = (macro.initialStockIndex ?? 5000) * (1 + macro.cumulativeInflation);
            const priceRatio = baseline > 0 ? currentPrice / baseline : 0;

            const bubbleRisk = macro.bubbleRiskIndex ?? 0;
            if (bubbleRisk > BUBBLE_RISK_THRESHOLD && dailyReturn > 0) {
                dailyReturn *= BUBBLE_AMPLIFY_FACTOR;
            }
            if ((macro.postBurstRecoveryDays ?? 0) > 0 && priceRatio > STOCK_POST_BURST_DRAG_MIN_RATIO) {
                dailyReturn += POST_BURST_MEAN_REVERSION;
            }
            if (bubbleRisk > BUBBLE_RISK_THRESHOLD && Math.random() < BURST_DAILY_PROBABILITY) {
                burstMultiplier = 1 + (BURST_MIN + Math.random() * (BURST_MAX - BURST_MIN));
                macro.bubbleRiskIndex = 0;
                macro.postBurstRecoveryDays = POST_BURST_DAYS;
            }
            dailyReturn += getStockRecoveryDailyReturn(macro, currentPrice);
        }

        // Bitcoin parabolic run: when sentiment high and adoption meaningful, momentum extends gains
        if (asset === 'bitcoin' && macro.marketSentiment > 0.6 && macro.bitcoinAdoption > 20) {
            dailyReturn += 0.0002; // ~7.5% annual extra when conditions met
        }

        // Apply ongoing return modifiers from active events
        dailyReturn += getEventReturnModifiers(asset, macro, now);

        // Apply correlation breakdown shock to stocks and bonds
        if (isCorrelationBreakdown && (asset === 'stock_index' || asset === 'bond_index')) {
            dailyReturn += correlationShock;
        }

        // Special handling for bonds: inverse correlation with interest rate changes
        // This is a direct price adjustment, not a return adjustment
        let bondPriceMultiplier = 1.0;
        if (asset === 'bond_index' && interestRateChange !== 0) {
            // When interest rates rise, bond prices fall (and vice versa)
            // Price change = -duration * interest rate change
            // This is an immediate price adjustment, not spread over time
            const bondPriceAdjustment = -interestRateChange * bondDuration;
            bondPriceMultiplier = 1 + bondPriceAdjustment;
        }

        // Calculate daily volatility from annual volatility
        // Daily volatility = annual volatility / sqrt(365)
        let annualVolatility = config.volatility;
        if (asset === 'bitcoin') {
            // Bitcoin volatility decreases with adoption
            annualVolatility = config.volatility * (1 - macro.bitcoinAdoption / 200);
        }
        let dailyVolatility = annualVolatility / Math.sqrt(365);

        // Volatility clustering: gold and bitcoin have elevated vol after large moves
        if (asset === 'gold' && (macro.goldVolatilityClusterRemaining ?? 0) > 0) {
            dailyVolatility *= CLUSTER_VOL_MULTIPLIER;
            macro.goldVolatilityClusterRemaining = Math.max(0, (macro.goldVolatilityClusterRemaining ?? 0) - 1);
        } else if (asset === 'bitcoin' && (macro.bitcoinVolatilityClusterRemaining ?? 0) > 0) {
            dailyVolatility *= CLUSTER_VOL_MULTIPLIER;
            macro.bitcoinVolatilityClusterRemaining = Math.max(0, (macro.bitcoinVolatilityClusterRemaining ?? 0) - 1);
        }

        // Apply volatility using correlated random shocks
        // Stocks are the reference asset; other assets correlate to stocks
        // Gold and bitcoin: fat-tailed shocks (rare large moves)
        let randomShock: number;
        if (asset === 'stock_index') {
            // Stocks use independent shock (they are the reference)
            randomShock = stockReferenceShock * dailyVolatility;
        } else if (asset === 'gold' || asset === 'bitcoin') {
            const correlation = getAssetCorrelation(asset, 'stock_index', macro);
            let baseShock = generateCorrelatedShock(
                asset,
                'stock_index',
                stockReferenceShock,
                correlation,
                dailyVolatility
            );
            if (Math.random() < TAIL_EVENT_PROBABILITY) {
                const tailSign = macro.fearIndex > 60 && Math.random() < 0.7 ? -1 : Math.sign(normalRandom());
                baseShock = (tailSign || 1) * Math.abs(normalRandom()) * dailyVolatility * TAIL_EVENT_MAGNITUDE;
            }
            randomShock = baseShock;
            if (Math.abs(randomShock) > LARGE_MOVE_VOL_MULTIPLIER * dailyVolatility) {
                if (asset === 'gold') {
                    macro.goldVolatilityClusterRemaining = VOLATILITY_CLUSTER_DAYS;
                } else {
                    macro.bitcoinVolatilityClusterRemaining = VOLATILITY_CLUSTER_DAYS;
                }
            }
        } else {
            // Bonds, real estate
            const correlation = getAssetCorrelation(asset, 'stock_index', macro);
            randomShock = generateCorrelatedShock(
                asset,
                'stock_index',
                stockReferenceShock,
                correlation,
                dailyVolatility
            );
        }

        const randomFactor = 1 + randomShock;

        // Update price: geometric Brownian motion model
        // newPrice = currentPrice * exp(dailyReturn - 0.5 * dailyVolatility^2) * (1 + randomShock)
        // Simplified to: currentPrice * (1 + dailyReturn) * (1 + randomShock)
        // The -0.5 * dailyVolatility^2 term is small for daily returns, so we omit it
        let newPrice = currentPrice * (1 + dailyReturn) * randomFactor * burstMultiplier;

        // Apply bond price adjustment for interest rate changes (immediate price impact)
        if (asset === 'bond_index') {
            newPrice *= bondPriceMultiplier;
            // Bonds should have a minimum floor to prevent trending to zero
            // Minimum is 10% of initial price (bonds can lose value but shouldn't become worthless)
            const minBondPrice = 10; // 10% of initial bond index price of 100
            newPrice = Math.max(minBondPrice, newPrice);
        }

        macro.assetPrices[priceKey] = Math.max(0.01, newPrice); // Prevent negative prices
    }
}

/**
 * Get asset name
 */
export function getAssetName(asset: TradableAsset): string {
    return ASSET_CONFIGS[asset].name;
}

/**
 * Get asset volatility
 */
export function getAssetVolatility(asset: TradableAsset, macro: MacroState): number {
    const config = ASSET_CONFIGS[asset];
    if (asset === 'bitcoin') {
        return config.volatility * (1 - macro.bitcoinAdoption / 200);
    }
    return config.volatility;
}
