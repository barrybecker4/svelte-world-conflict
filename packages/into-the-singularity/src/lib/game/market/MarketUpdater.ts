// Market price simulation and updates

import type { MacroState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import { getAssetPriceKey, TRADABLE_ASSETS } from './assetKeys';
import { isFiatOrTransitional } from './monetaryStandard';
import {
    type AssetConfig,
    calculateExpectedReturn,
    getEventReturnModifiers,
    applyStockExpectedReturnFloor,
    applyDepressedStockNetDailyReturnFloor,
    applyBitcoinDepressedDailyReturnFloor
} from './assetReturns';
import { ASSET_CONFIGS } from './config';
import { normalRandom, updateCorrelationState, getAssetCorrelation, generateCorrelatedShock } from './correlations';
import { updateStockBubbleState, applyStockBubbleEffects } from './stockBubble';
import { getInflationAdjustedBaseline } from './baselines';
import { getBitcoinAnnualVolatility, VOLATILITY_CLUSTER_DAYS as BTC_VOLATILITY_CLUSTER_DAYS } from './bitcoin';
import { EXTERNAL_BTC_HOLDING_FRACTION, BTC_AVAILABLE_SUPPLY } from '$lib/game/constants/gameConstants';
import { RETURN_MEAN_REVERSION_UTILIZATION_SMOOTH_ALPHA } from './bitcoin/constants';

const BTC_BELOW_BASELINE_VOL_MULTIPLIER = 0.6;
const BTC_BELOW_BASELINE_VOL_RATIO_THRESHOLD = 0.8;
const BTC_BELOW_BASELINE_MAX_NEGATIVE_DAILY_SHOCK = -0.02;
/** When deeply depressed (< 50% baseline), cap negative shock so recovery can overcome it. */
const BTC_DEEPLY_DEPRESSED_MAX_NEGATIVE_SHOCK = -0.01;
/** When crash-level (< 20% baseline), tighter cap to allow bounce-back. */
const BTC_CRASH_MAX_NEGATIVE_SHOCK = -0.005;

export type { TradableAsset };
export {
    getBtcScarcityUtilizationPremium,
    applyStockExpectedReturnFloor,
    getStockRecoveryDailyReturn,
    decayStructuralRegimeShifts,
    applyDepressedStockNetDailyReturnFloor
} from './assetReturns';

// Track previous interest rate for bond price inverse correlation
let previousInterestRate: number | null = null;

const TAIL_EVENT_PROBABILITY = 0.001;
const TAIL_EVENT_MAGNITUDE = 3;
const LARGE_MOVE_VOL_MULTIPLIER = 2;
const GOLD_VOLATILITY_CLUSTER_DAYS = 7;
const CLUSTER_VOL_MULTIPLIER = 1.5;
const BOND_DURATION = 7;
const MIN_BOND_PRICE = 10;
const MIN_ASSET_PRICE_FIAT = 0.01;
const MIN_ASSET_PRICE_BTC = 1e-8;

const HIGH_INFLATION_THRESHOLD = 0.08;
const HIGH_INFLATION_BTC_FLOOR_MULTIPLIER = 1.2;

interface SingleAssetContext {
    interestRateChange: number;
    isCorrelationBreakdown: boolean;
    correlationShock: number;
    stockReferenceShock: number;
}

function applyTailEvent(
    baseShock: number,
    macro: MacroState,
    dailyVolatility: number
): number {
    if (Math.random() >= TAIL_EVENT_PROBABILITY) return baseShock;
    const tailSign =
        macro.fearIndex > 60 && Math.random() < 0.7 ? -1 : Math.sign(normalRandom());
    return (
        (tailSign || 1) *
        Math.abs(normalRandom()) *
        dailyVolatility *
        TAIL_EVENT_MAGNITUDE
    );
}

function triggerVolatilityCluster(macro: MacroState, asset: TradableAsset): void {
    if (asset === 'gold') macro.goldVolatilityClusterRemaining = GOLD_VOLATILITY_CLUSTER_DAYS;
    if (asset === 'bitcoin') macro.bitcoinVolatilityClusterRemaining = BTC_VOLATILITY_CLUSTER_DAYS;
}

function computeRandomShockForAsset(
    asset: TradableAsset,
    macro: MacroState,
    dailyVolatility: number,
    ctx: SingleAssetContext,
    currentBitcoinPrice?: number
): number {
    if (asset === 'stock_index') {
        return ctx.stockReferenceShock * dailyVolatility;
    }
    const correlation = getAssetCorrelation(asset, 'stock_index', macro);
    let baseShock = generateCorrelatedShock(
        asset,
        'stock_index',
        ctx.stockReferenceShock,
        correlation,
        dailyVolatility
    );
    if (asset === 'gold' || asset === 'bitcoin') {
        baseShock = applyTailEvent(baseShock, macro, dailyVolatility);
        if (asset === 'bitcoin' && currentBitcoinPrice != null && isFiatOrTransitional(macro.monetaryStandard)) {
            const baseline = getInflationAdjustedBaseline(macro, macro.initialBitcoinPrice, 100_000);
            if (baseline > 0 && currentBitcoinPrice < baseline && baseShock < 0) {
                const ratio = currentBitcoinPrice / baseline;
                const cap =
                    ratio < 0.2
                        ? BTC_CRASH_MAX_NEGATIVE_SHOCK
                        : ratio < 0.5
                          ? BTC_DEEPLY_DEPRESSED_MAX_NEGATIVE_SHOCK
                          : BTC_BELOW_BASELINE_MAX_NEGATIVE_DAILY_SHOCK;
                baseShock = Math.max(baseShock, cap);
            }
        }
        if (Math.abs(baseShock) > LARGE_MOVE_VOL_MULTIPLIER * dailyVolatility) {
            triggerVolatilityCluster(macro, asset);
        }
        return baseShock;
    }
    return baseShock;
}

function applyBitcoinExpectedReturnFloor(expectedReturn: number, macro: MacroState): number {
    if (!isFiatOrTransitional(macro.monetaryStandard)) return expectedReturn;
    let result = expectedReturn + macro.inflationRate * (macro.inflationRate >= HIGH_INFLATION_THRESHOLD ? 0.5 : 0.4);
    if (
        macro.inflationRate >= HIGH_INFLATION_THRESHOLD &&
        result < macro.inflationRate * HIGH_INFLATION_BTC_FLOOR_MULTIPLIER
    ) {
        result = macro.inflationRate * HIGH_INFLATION_BTC_FLOOR_MULTIPLIER;
    }
    return result;
}

function getEffectiveDailyVolatility(
    asset: TradableAsset,
    config: AssetConfig,
    macro: MacroState,
    currentPrice?: number
): number {
    let annualVolatility = config.volatility;
    if (asset === 'bitcoin') {
        annualVolatility = getBitcoinAnnualVolatility(macro, config.volatility);
        if (currentPrice != null && isFiatOrTransitional(macro.monetaryStandard)) {
            const baseline = getInflationAdjustedBaseline(macro, macro.initialBitcoinPrice, 100_000);
            if (baseline > 0 && currentPrice / baseline < BTC_BELOW_BASELINE_VOL_RATIO_THRESHOLD) {
                annualVolatility *= BTC_BELOW_BASELINE_VOL_MULTIPLIER;
            }
        }
    }
    let dailyVolatility = annualVolatility / Math.sqrt(365);
    if (asset === 'gold' && (macro.goldVolatilityClusterRemaining ?? 0) > 0) {
        dailyVolatility *= CLUSTER_VOL_MULTIPLIER;
        macro.goldVolatilityClusterRemaining = Math.max(0, (macro.goldVolatilityClusterRemaining ?? 0) - 1);
    }
    if (asset === 'bitcoin' && (macro.bitcoinVolatilityClusterRemaining ?? 0) > 0) {
        dailyVolatility *= CLUSTER_VOL_MULTIPLIER;
        macro.bitcoinVolatilityClusterRemaining = Math.max(0, (macro.bitcoinVolatilityClusterRemaining ?? 0) - 1);
    }
    return dailyVolatility;
}

function computeNewPrice(
    currentPrice: number,
    dailyReturn: number,
    randomShock: number,
    burstMultiplier: number,
    bondPriceMultiplier: number,
    asset: TradableAsset,
    minAssetPrice: number
): number {
    let newPrice = currentPrice * (1 + dailyReturn) * (1 + randomShock) * burstMultiplier;
    if (asset === 'bond_index') {
        newPrice *= bondPriceMultiplier;
        newPrice = Math.max(MIN_BOND_PRICE, newPrice);
    }
    return Math.max(minAssetPrice, newPrice);
}

function updateBtcUtilizationSmoothedForMeanReversion(macro: MacroState): void {
    if (macro.monetaryStandard === 'bitcoin') return;
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    const currentUtil =
        maxGameHoldings > 0 ? (macro.companyBtcHoldings ?? 0) / maxGameHoldings : 0;
    const prev = macro.btcUtilizationSmoothedForMeanReversion;
    if (prev == null) {
        macro.btcUtilizationSmoothedForMeanReversion = currentUtil;
    } else {
        macro.btcUtilizationSmoothedForMeanReversion =
            RETURN_MEAN_REVERSION_UTILIZATION_SMOOTH_ALPHA * currentUtil +
            (1 - RETURN_MEAN_REVERSION_UTILIZATION_SMOOTH_ALPHA) * prev;
    }
}

function updateSingleAssetPrice(asset: TradableAsset, macro: MacroState, now: Date, ctx: SingleAssetContext): void {
    if (asset === 'bitcoin' && macro.monetaryStandard === 'bitcoin') return;
    const config = ASSET_CONFIGS[asset];
    const priceKey = getAssetPriceKey(asset);
    const currentPrice = macro.assetPrices[priceKey] || 0;
    if (currentPrice <= 0) return;

    if (asset === 'stock_index') updateStockBubbleState(macro, currentPrice);

    let expectedReturn = calculateExpectedReturn(asset, macro, currentPrice, now, ASSET_CONFIGS);
    if (asset === 'stock_index') expectedReturn = applyStockExpectedReturnFloor(expectedReturn, macro);
    if (asset === 'bitcoin') expectedReturn = applyBitcoinExpectedReturnFloor(expectedReturn, macro);

    let dailyReturn = expectedReturn / 365;
    let burstMultiplier = 1;
    if (asset === 'stock_index') {
        const bubbleEffects = applyStockBubbleEffects(dailyReturn, macro, currentPrice);
        dailyReturn = bubbleEffects.dailyReturn;
        burstMultiplier = bubbleEffects.burstMultiplier;
    }
    if (asset === 'bitcoin' && macro.marketSentiment > 0.6 && macro.bitcoinAdoption > 20) {
        dailyReturn += 0.0002;
    }
    dailyReturn += getEventReturnModifiers(asset, macro, now);
    if (asset === 'stock_index') {
        dailyReturn = applyDepressedStockNetDailyReturnFloor(dailyReturn, macro, currentPrice);
    }
    if (asset === 'bitcoin') {
        dailyReturn = applyBitcoinDepressedDailyReturnFloor(dailyReturn, macro, currentPrice);
    }
    if (ctx.isCorrelationBreakdown && (asset === 'stock_index' || asset === 'bond_index')) {
        dailyReturn += ctx.correlationShock;
    }

    const bondPriceMultiplier =
        asset === 'bond_index' && ctx.interestRateChange !== 0
            ? 1 - ctx.interestRateChange * BOND_DURATION
            : 1.0;
    const dailyVolatility = getEffectiveDailyVolatility(
        asset,
        config,
        macro,
        asset === 'bitcoin' ? currentPrice : undefined
    );
    const randomShock = computeRandomShockForAsset(
        asset,
        macro,
        dailyVolatility,
        ctx,
        asset === 'bitcoin' ? currentPrice : undefined
    );
    const newPrice = computeNewPrice(
        currentPrice,
        dailyReturn,
        randomShock,
        burstMultiplier,
        bondPriceMultiplier,
        asset,
        macro.monetaryStandard === 'bitcoin' && asset !== 'bitcoin'
            ? MIN_ASSET_PRICE_BTC
            : MIN_ASSET_PRICE_FIAT
    );

    if (asset === 'bitcoin') {
        let blendOld = 0.2;
        if (isFiatOrTransitional(macro.monetaryStandard)) {
            const baseline = getInflationAdjustedBaseline(macro, macro.initialBitcoinPrice, 100_000);
            if (baseline > 0) {
                const ratio = currentPrice / baseline;
                if (ratio < 0.5) blendOld = 0.1;
            }
        }
        macro.assetPrices[priceKey] = Math.max(
            MIN_ASSET_PRICE_FIAT,
            currentPrice * blendOld + newPrice * (1 - blendOld)
        );
        return;
    }
    if (macro.monetaryStandard === 'bitcoin' && macro.assetPricesAtBtcTransition) {
        macro.assetPrices[priceKey] = Math.max(MIN_ASSET_PRICE_BTC, newPrice);
    } else {
        macro.assetPrices[priceKey] = newPrice;
    }
}

/**
 * Update market prices for all assets
 * Called daily in simulation
 */
export function updateMarketPrices(macro: MacroState, currentDate: Date): void {
    updateBtcUtilizationSmoothedForMeanReversion(macro);

    const interestRateChange = previousInterestRate !== null ? macro.interestRate - previousInterestRate : 0;
    previousInterestRate = macro.interestRate;

    const { isCorrelationBreakdown, correlationShock } = updateCorrelationState(macro);
    const ctx: SingleAssetContext = {
        interestRateChange,
        isCorrelationBreakdown,
        correlationShock,
        stockReferenceShock: normalRandom()
    };

    for (const asset of TRADABLE_ASSETS) {
        updateSingleAssetPrice(asset, macro, currentDate, ctx);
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
        return getBitcoinAnnualVolatility(macro, config.volatility);
    }
    return config.volatility;
}
