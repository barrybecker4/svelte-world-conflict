// Asset expected return calculations

import type { MacroState } from '$lib/game/types';
import { BLACK_SWAN_EVENTS } from '$lib/game/events/eventCatalog';
import type { TradableAsset } from '$lib/game/types/events';
import { calculateAIWorkforcePercentage } from '$lib/game/macro/macroIndicators';
import { EXTERNAL_BTC_HOLDING_FRACTION, BTC_AVAILABLE_SUPPLY } from '$lib/game/constants/gameConstants';

export interface AssetConfig {
    name: string;
    volatility: number;
    baseReturn: number | ((macro: MacroState) => number);
    drivers: string[];
}

/** Bitcoin halving years - block rewards halve ~every 4 years. Effect diminishes over time. */
const HALVING_YEARS = [2024, 2028, 2032, 2036, 2040, 2044];
const BASE_HALVING_BOOST = 0.2; // 20% annual return boost in first cycle post-halving

/** Scarcity premium: Bitcoin gains long-term value vs gold as supply becomes more scarce. */
const SCARCITY_PREMIUM_CAP = 0.08; // Max 8% annual

/** AI agents prefer Bitcoin (digital, L2) over gold/stablecoins. Scale by AI workforce share. */
const AI_DEMAND_PREMIUM_CAP = 0.08; // Max ~8% annual when AI is 100% of workforce

/** Utilization (share of allocable BTC held by game companies) above which daily return premium kicks in. */
const BTC_SCARCITY_THRESHOLD = 0.2;
const BTC_SCARCITY_STRENGTH = 0.85;
const BTC_SCARCITY_HIGH_UTIL = 0.8;

/** Stock index below this fraction of inflation-adjusted baseline is "depressed" and gets recovery pull. */
const STOCK_DEPRESSED_THRESHOLD = 0.2;
const STOCK_RECOVERY_MAX_ANNUAL = 0.12;
const TOTAL_COLLAPSE_EVENT_IDS = new Set(['nuclear_war_extinction', 'humanity_wipeout', 'nuclear_war_collapse']);
const MIN_STOCK_EXPECTED_ANNUAL_PREMIUM = 0.01;

/** Wealth-share anchor: pull BTC price toward adoption-implied target. Max ~7.5% annual. */
const WEALTH_SHARE_ANCHOR_STRENGTH = 0.045;

/**
 * Annual return premium from utilization scarcity. Exported for testing.
 * MarketUpdater: daily return premium. investments: trade execution scarcity multiplier (different formula).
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
 * Calculate ongoing return modifiers from active events
 * Severe long-duration events apply additional daily return penalties
 */
export function getEventReturnModifiers(asset: TradableAsset, macro: MacroState, currentDate: Date): number {
    let modifier = 0;

    for (const activeEvent of macro.activeEvents) {
        if (activeEvent.endDate === null) continue;
        if (activeEvent.endDate <= currentDate) continue;

        const eventDef = BLACK_SWAN_EVENTS.find(e => e.id === activeEvent.id);
        if (!eventDef) continue;
        if (eventDef.severity < 3) continue;

        if (eventDef.assetsAffected && eventDef.assetsAffected.includes(asset)) {
            const dailyPenalty = eventDef.severity === 5 ? -0.0002 : eventDef.severity === 4 ? -0.00015 : -0.0001;
            modifier += dailyPenalty;
        }
    }

    return modifier;
}

/**
 * Get the aggregate structural regime multiplier for an asset from active regime shifts.
 */
export function getStructuralRegimeMultiplier(asset: TradableAsset, macro: MacroState): number {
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
    if (yearsSinceHalving > 4) return 0;
    const cyclePhase =
        yearsSinceHalving < 1.5 ? 0.8 + yearsSinceHalving * 0.2 : Math.max(0, 1.2 - yearsSinceHalving * 0.35);
    const diminishingFactor = 1 / (1 + halvingIndex * 0.25);
    return BASE_HALVING_BOOST * Math.max(0, cyclePhase) * diminishingFactor;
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
    const adoptionScarcityPremium = adoptionFactor * adoptionFactor * 0.06;
    const aiWorkforcePct = calculateAIWorkforcePercentage(macro);
    const aiDemandPremium = Math.pow(aiWorkforcePct, 0.7) * AI_DEMAND_PREMIUM_CAP;
    const btcBaseline = 100000;
    const btcInflationAdjusted = btcBaseline * (1 + macro.cumulativeInflation);
    const btcPriceRatio = currentPrice / btcInflationAdjusted;
    const btcMeanReversion = btcPriceRatio > 5 ? Math.max(-0.2, -0.04 * (btcPriceRatio - 5)) : 0;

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
 * Calculate expected annual return for an asset
 */
export function calculateExpectedReturn(
    asset: TradableAsset,
    macro: MacroState,
    currentPrice: number,
    gameDate: Date,
    assetConfigs: Record<TradableAsset, AssetConfig>
): number {
    const config = assetConfigs[asset];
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
