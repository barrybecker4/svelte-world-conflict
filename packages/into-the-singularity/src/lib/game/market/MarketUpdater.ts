// Market price simulation and updates

import type { MacroState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import { getAssetPriceKey, TRADABLE_ASSETS } from './assetKeys';
import {
    type AssetConfig,
    calculateExpectedReturn,
    getEventReturnModifiers,
    applyStockExpectedReturnFloor,
    applyDepressedStockNetDailyReturnFloor
} from './assetReturns';
import { normalRandom, updateCorrelationState, getAssetCorrelation, generateCorrelatedShock } from './correlations';
import { updateStockBubbleState, applyStockBubbleEffects } from './stockBubble';
import { getBitcoinAnnualVolatility, VOLATILITY_CLUSTER_DAYS as BTC_VOLATILITY_CLUSTER_DAYS } from './bitcoin';

export type { TradableAsset };
export {
    getBtcScarcityUtilizationPremium,
    applyStockExpectedReturnFloor,
    getStockRecoveryDailyReturn,
    decayStructuralRegimeShifts,
    applyDepressedStockNetDailyReturnFloor
} from './assetReturns';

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

const TAIL_EVENT_PROBABILITY = 0.001;
const TAIL_EVENT_MAGNITUDE = 3;
const LARGE_MOVE_VOL_MULTIPLIER = 2;
const CLUSTER_VOL_MULTIPLIER = 1.5;
const BOND_DURATION = 7;
const MIN_BOND_PRICE = 10;

/** Inflation rate above which we enforce a floor on Bitcoin expected return (flight to Bitcoin). */
const HIGH_INFLATION_THRESHOLD = 0.08;
/** When inflation >= threshold, Bitcoin expected return is at least inflation * this (e.g. 1.2 = 20% premium). */
const HIGH_INFLATION_BTC_FLOOR_MULTIPLIER = 1.2;

interface SingleAssetContext {
    interestRateChange: number;
    isCorrelationBreakdown: boolean;
    correlationShock: number;
    stockReferenceShock: number;
}

function computeRandomShockForAsset(
    asset: TradableAsset,
    macro: MacroState,
    dailyVolatility: number,
    ctx: SingleAssetContext
): number {
    if (asset === 'stock_index') {
        return ctx.stockReferenceShock * dailyVolatility;
    }
    if (asset === 'gold' || asset === 'bitcoin') {
        const correlation = getAssetCorrelation(asset, 'stock_index', macro);
        let baseShock = generateCorrelatedShock(
            asset,
            'stock_index',
            ctx.stockReferenceShock,
            correlation,
            dailyVolatility
        );
        if (Math.random() < TAIL_EVENT_PROBABILITY) {
            const tailSign =
                macro.fearIndex > 60 && Math.random() < 0.7 ? -1 : Math.sign(normalRandom());
            baseShock =
                (tailSign || 1) *
                Math.abs(normalRandom()) *
                dailyVolatility *
                TAIL_EVENT_MAGNITUDE;
        }
        if (
            Math.abs(baseShock) >
            LARGE_MOVE_VOL_MULTIPLIER * dailyVolatility
        ) {
            if (asset === 'gold') macro.goldVolatilityClusterRemaining = 7;
            if (asset === 'bitcoin')
                macro.bitcoinVolatilityClusterRemaining = BTC_VOLATILITY_CLUSTER_DAYS;
        }
        return baseShock;
    }
    const correlation = getAssetCorrelation(asset, 'stock_index', macro);
    return generateCorrelatedShock(
        asset,
        'stock_index',
        ctx.stockReferenceShock,
        correlation,
        dailyVolatility
    );
}

function updateSingleAssetPrice(asset: TradableAsset, macro: MacroState, now: Date, ctx: SingleAssetContext): void {
    if (asset === 'bitcoin' && macro.monetaryStandard === 'bitcoin') return;
    const config = ASSET_CONFIGS[asset];
    const priceKey = getAssetPriceKey(asset);
    const currentPrice = macro.assetPrices[priceKey] || 0;
    if (currentPrice <= 0) return;

    if (asset === 'stock_index') {
        updateStockBubbleState(macro, currentPrice);
    }

    let expectedReturn = calculateExpectedReturn(asset, macro, currentPrice, now, ASSET_CONFIGS);
    if (asset === 'stock_index') {
        expectedReturn = applyStockExpectedReturnFloor(expectedReturn, macro);
    }
    if (
        asset === 'bitcoin' &&
        (macro.monetaryStandard === 'fiat' || macro.monetaryStandard === 'transitional')
    ) {
        const inflationCoeff = macro.inflationRate >= HIGH_INFLATION_THRESHOLD ? 0.5 : 0.4;
        expectedReturn += macro.inflationRate * inflationCoeff;
        if (
            macro.inflationRate >= HIGH_INFLATION_THRESHOLD &&
            expectedReturn < macro.inflationRate * HIGH_INFLATION_BTC_FLOOR_MULTIPLIER
        ) {
            expectedReturn = macro.inflationRate * HIGH_INFLATION_BTC_FLOOR_MULTIPLIER;
        }
    }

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

    if (ctx.isCorrelationBreakdown && (asset === 'stock_index' || asset === 'bond_index')) {
        dailyReturn += ctx.correlationShock;
    }

    if (asset === 'stock_index') {
        dailyReturn = applyDepressedStockNetDailyReturnFloor(dailyReturn, macro, currentPrice);
    }

    let bondPriceMultiplier = 1.0;
    if (asset === 'bond_index' && ctx.interestRateChange !== 0) {
        bondPriceMultiplier = 1 - ctx.interestRateChange * BOND_DURATION;
    }

    let annualVolatility = config.volatility;
    if (asset === 'bitcoin') {
        annualVolatility = getBitcoinAnnualVolatility(macro, config.volatility);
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

    const randomShock = computeRandomShockForAsset(
        asset,
        macro,
        dailyVolatility,
        ctx
    );

    let newPrice = currentPrice * (1 + dailyReturn) * (1 + randomShock) * burstMultiplier;

    if (asset === 'bond_index') {
        newPrice *= bondPriceMultiplier;
        newPrice = Math.max(MIN_BOND_PRICE, newPrice);
    }

    if (asset === 'bitcoin') {
        const blended = currentPrice * 0.3 + newPrice * 0.7;
        macro.assetPrices[priceKey] = Math.max(0.01, blended);
        return;
    }
    macro.assetPrices[priceKey] = Math.max(0.01, newPrice);
}

/**
 * Update market prices for all assets
 * Called daily in simulation
 */
export function updateMarketPrices(macro: MacroState, currentDate: Date): void {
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
