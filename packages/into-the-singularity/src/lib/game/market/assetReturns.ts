// Asset expected return calculations

import type { MacroState } from '$lib/game/types';
import { BLACK_SWAN_EVENTS } from '$lib/game/events/eventCatalog';
import type { TradableAsset } from '$lib/game/types/events';
import { calculateAIWorkforcePercentage } from '$lib/game/macro/macroIndicators';
import { calculateBitcoinReturnAdjustment, getBtcScarcityUtilizationPremium } from './bitcoin';
import { getInflationAdjustedBaseline } from './baselines';
import { isFiatOrTransitional } from './monetaryStandard';

export { getBtcScarcityUtilizationPremium };

export interface AssetConfig {
    name: string;
    volatility: number;
    baseReturn: number | ((macro: MacroState) => number);
}

/** Stock index below this fraction of inflation-adjusted baseline is "deeply depressed" and gets strong recovery. */
const STOCK_DEPRESSED_THRESHOLD = 0.2;
const STOCK_RECOVERY_MAX_ANNUAL = 0.12;
/** Stock index between this and MODERATE_RECOVERY_CEILING gets moderate recovery (e.g. after 40% shock). */
const STOCK_MODERATE_RECOVERY_CEILING = 0.8;
const STOCK_MODERATE_RECOVERY_MAX_ANNUAL = 0.03;
const TOTAL_COLLAPSE_EVENT_IDS = new Set(['nuclear_war_extinction', 'humanity_wipeout', 'nuclear_war_collapse']);
const MIN_STOCK_EXPECTED_ANNUAL_PREMIUM = 0.01;

/** Minimum real annual return when stock is depressed (net daily return floor). Allows recovery after events/regime. */
export const STOCK_DEPRESSED_RECOVERY_REAL_FLOOR = 0.02;

/** Price ratio below this (vs inflation-adjusted baseline) triggers stronger net daily return floor. */
export const STOCK_DEPRESSED_FLOOR_THRESHOLD = 1.0;

/** Bitcoin: price ratio below this (vs inflation-adjusted baseline) gets a recovery daily return floor. 1.0 = any drop from starting price gets floor. */
const BTC_DEPRESSED_RATIO_THRESHOLD = 0.98;
/** Bitcoin: ratio below this gets stronger recovery floor (deeply depressed). */
const BTC_DEEPLY_DEPRESSED_RATIO_THRESHOLD = 0.5;
/** Bitcoin: ratio below this gets strongest recovery (crash-level). */
const BTC_CRASH_RATIO_THRESHOLD = 0.2;
/** Bitcoin: minimum real annual return when deeply depressed (so price recovers over time). */
const BTC_DEPRESSED_RECOVERY_REAL_ANNUAL = 0.22;
/** Bitcoin: minimum real annual return when crash-level (< 20% of baseline). */
const BTC_CRASH_RECOVERY_REAL_ANNUAL = 0.35;
/** Bitcoin: minimum real annual return when moderately below baseline. */
const BTC_MODERATE_RECOVERY_REAL_ANNUAL = 0.02;

/** Minimum real annual return for stocks in all conditions when not in total collapse (prevents sustained drift down). */
const STOCK_ALWAYS_MIN_REAL_ANNUAL = 0.005;

/**
 * True if a total-collapse event is active (no recovery floor applied).
 */
export function isTotalCollapse(macro: MacroState): boolean {
    return macro.activeEvents.some(e => TOTAL_COLLAPSE_EVENT_IDS.has(e.id));
}

/**
 * Floor net daily return for stocks so the market does not trend down indefinitely.
 * When not in total collapse: always at least inflation + 0.5% real.
 * When below inflation-adjusted baseline (priceRatio < 1): at least inflation + STOCK_DEPRESSED_RECOVERY_REAL_FLOOR (1% real).
 * Exported for unit tests and used by MarketUpdater.
 */
export function getStockBaselineInPriceUnits(macro: MacroState): number {
    return getInflationAdjustedBaseline(macro, macro.initialStockIndex, 5000);
}

export function applyDepressedStockNetDailyReturnFloor(
    dailyReturn: number,
    macro: MacroState,
    currentPrice: number
): number {
    if (isTotalCollapse(macro)) return dailyReturn;
    const baseline = getStockBaselineInPriceUnits(macro);
    const priceRatio = baseline > 0 ? currentPrice / baseline : 0;
    const realFloor =
        priceRatio < STOCK_DEPRESSED_FLOOR_THRESHOLD
            ? STOCK_DEPRESSED_RECOVERY_REAL_FLOOR
            : STOCK_ALWAYS_MIN_REAL_ANNUAL;
    const minDaily = (macro.inflationRate + realFloor) / 365;
    return Math.max(dailyReturn, minDaily);
}

/**
 * Floor net daily return for Bitcoin when price is below inflation-adjusted baseline (fiat/transitional only).
 * Ensures price recovers toward baseline over time instead of staying depressed after volatility shocks.
 */
export function applyBitcoinDepressedDailyReturnFloor(
    dailyReturn: number,
    macro: MacroState,
    currentPrice: number
): number {
    if (!isFiatOrTransitional(macro.monetaryStandard)) return dailyReturn;
    const baseline = getInflationAdjustedBaseline(macro, macro.initialBitcoinPrice, 100_000);
    if (baseline <= 0) return dailyReturn;
    const priceRatio = currentPrice / baseline;
    if (priceRatio >= BTC_DEPRESSED_RATIO_THRESHOLD) return dailyReturn;
    const realAnnual =
        priceRatio < BTC_CRASH_RATIO_THRESHOLD
            ? BTC_CRASH_RECOVERY_REAL_ANNUAL
            : priceRatio < BTC_DEEPLY_DEPRESSED_RATIO_THRESHOLD
              ? BTC_DEPRESSED_RECOVERY_REAL_ANNUAL
              : BTC_MODERATE_RECOVERY_REAL_ANNUAL;
    const minDaily = (macro.inflationRate + realAnnual) / 365;
    return Math.max(dailyReturn, minDaily);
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
 * Deep depression (< 20% of baseline): strong recovery up to 12% annual.
 * Moderate depression (20–80% of baseline): tapered recovery up to 3% annual so markets recover over years.
 * Exported for unit tests.
 */
export function getStockRecoveryDailyReturn(macro: MacroState, currentPrice: number): number {
    if (macro.activeEvents.some(e => TOTAL_COLLAPSE_EVENT_IDS.has(e.id))) return 0;
    const baseline = getStockBaselineInPriceUnits(macro);
    const priceRatio = baseline > 0 ? currentPrice / baseline : 0;

    if (priceRatio < STOCK_DEPRESSED_THRESHOLD) {
        const recoveryAnnual =
            STOCK_RECOVERY_MAX_ANNUAL * (1 - priceRatio / STOCK_DEPRESSED_THRESHOLD);
        return recoveryAnnual / 365;
    }
    if (priceRatio < STOCK_MODERATE_RECOVERY_CEILING) {
        const bandWidth = STOCK_MODERATE_RECOVERY_CEILING - STOCK_DEPRESSED_THRESHOLD;
        const recoveryAnnual =
            STOCK_MODERATE_RECOVERY_MAX_ANNUAL * (STOCK_MODERATE_RECOVERY_CEILING - priceRatio) / bandWidth;
        return recoveryAnnual / 365;
    }
    return 0;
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
            continue;
        }
        for (const asset of Object.keys(entry.assetMultipliers) as TradableAsset[]) {
            const current = entry.assetMultipliers[asset];
            if (current !== undefined) {
                entry.assetMultipliers[asset] = current * (1 - entry.decayRate);
            }
        }
    }
}

function getUnemploymentImpact(
    unemploymentTrend: number,
    unemploymentRate: number
): number {
    if (unemploymentTrend === 1 && unemploymentRate < 0.06) return 0.15;
    if (unemploymentRate > 0.08) return -(unemploymentRate - 0.05) * 0.5;
    if (unemploymentTrend === -1) return 0.1;
    return 0;
}

function calculateStockReturnAdjustment(macro: MacroState): number {
    const unemploymentChange = macro.unemploymentRate - macro.previousUnemploymentRate;
    const unemploymentTrend = unemploymentChange > 0.001 ? 1 : unemploymentChange < -0.001 ? -1 : 0;
    const unemploymentImpact = getUnemploymentImpact(
        unemploymentTrend,
        macro.unemploymentRate
    );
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

/** Max annual upward pull when gold is below inflation-adjusted baseline (fiat/transitional). */
const GOLD_BELOW_BASELINE_PULL_CAP_ANNUAL = 0.04;

function getGoldBaselineInPriceUnits(macro: MacroState): number {
    return getInflationAdjustedBaseline(macro, macro.initialGoldPrice, 2800);
}

function calculateGoldReturnAdjustment(macro: MacroState, currentPrice: number): number {
    const realRate = macro.interestRate - macro.inflationRate;
    const normalizedFear = macro.fearIndex / 100;
    const raw =
        normalizedFear * 0.2 +
        (1 - macro.fiatConfidence / 100) * 0.1 +
        -realRate * 0.1 +
        (macro.fiatConfidence < 50 ? 0.05 : 0);
    const inflationAdjusted = getGoldBaselineInPriceUnits(macro);
    const priceRatio = inflationAdjusted > 0 ? currentPrice / inflationAdjusted : 0;
    let meanReversion = priceRatio > 3 ? Math.max(-0.15, -0.05 * (priceRatio - 3)) : 0;
    const goldTransmuted = (macro.occurredEventIds ?? []).includes('gold_transmutation');
    if (
        !goldTransmuted &&
        isFiatOrTransitional(macro.monetaryStandard) &&
        priceRatio < 1 &&
        priceRatio > 0
    ) {
        const shortfall = 1 - priceRatio;
        const upwardPull = Math.min(
            GOLD_BELOW_BASELINE_PULL_CAP_ANNUAL,
            shortfall * 0.08
        );
        meanReversion += upwardPull;
    }
    return Math.max(-0.1, Math.min(0.15, raw + meanReversion));
}

/** Max annual upward pull when real estate is below inflation-adjusted baseline (fiat/transitional). */
const REAL_ESTATE_BELOW_BASELINE_PULL_CAP_ANNUAL = 0.08;
/** Shortfall coefficient: extra return per unit shortfall below baseline (stronger catch-up). */
const REAL_ESTATE_BELOW_BASELINE_SHORTFALL_COEFF = 0.15;

function getRealEstateBaselineInPriceUnits(macro: MacroState): number {
    return getInflationAdjustedBaseline(macro, macro.initialRealEstateIndex, 400);
}

/** Inflation rate above which we scale down the interest-rate penalty on real estate so it can track inflation. */
const REAL_ESTATE_HIGH_INFLATION_THRESHOLD = 0.15;
/** When inflation is above threshold, interest-rate terms are multiplied by this (reduced penalty). */
const REAL_ESTATE_HIGH_INFLATION_INTEREST_SCALE = 0.4;

function calculateRealEstateReturnAdjustment(macro: MacroState, currentPrice: number): number {
    const btcPenalty = macro.monetaryStandard === 'bitcoin' ? -0.05 : 0;
    const highInflation =
        isFiatOrTransitional(macro.monetaryStandard) &&
        (macro.inflationRate ?? 0) >= REAL_ESTATE_HIGH_INFLATION_THRESHOLD;
    const interestScale = highInflation ? REAL_ESTATE_HIGH_INFLATION_INTEREST_SCALE : 1;
    let adjustment =
        -macro.interestRate * 0.6 * interestScale +
        -Math.max(0, macro.interestRate - 0.05) * 0.2 * interestScale +
        (macro.globalPopulation / 8_000_000_000 - 1) * 0.015 +
        macro.gdpGrowthRate * 0.2 +
        btcPenalty;
    if (isFiatOrTransitional(macro.monetaryStandard)) {
        const inflationAdjusted = getRealEstateBaselineInPriceUnits(macro);
        const priceRatio = inflationAdjusted > 0 ? currentPrice / inflationAdjusted : 0;
        if (priceRatio < 1 && priceRatio > 0) {
            const shortfall = 1 - priceRatio;
            adjustment += Math.min(
                REAL_ESTATE_BELOW_BASELINE_PULL_CAP_ANNUAL,
                shortfall * REAL_ESTATE_BELOW_BASELINE_SHORTFALL_COEFF
            );
        }
    }
    return adjustment;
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
            adjustment = calculateBitcoinReturnAdjustment(
                macro,
                currentPrice,
                gameDate.getFullYear(),
                calculateAIWorkforcePercentage(macro)
            );
            break;
        case 'real_estate':
            adjustment = calculateRealEstateReturnAdjustment(macro, currentPrice);
            break;
    }
    const regimeMultiplier = getStructuralRegimeMultiplier(asset, macro);
    return baseReturn + adjustment + regimeMultiplier;
}
