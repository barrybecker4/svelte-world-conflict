// Market price simulation and updates

import type { MacroState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import { getAssetPriceKey, TRADABLE_ASSETS } from './assetKeys';
import { isFiatOrTransitional } from './monetaryStandard';
import {
    calculateExpectedReturn,
    getEventReturnModifiers,
    applyStockExpectedReturnFloor,
    applyDepressedStockNetDailyReturnFloor,
    applyBitcoinDepressedDailyReturnFloor
} from './assetReturns';
import { ASSET_CONFIGS } from './config';
import { normalRandom, updateCorrelationState } from './correlations';
import { updateStockBubbleState, applyStockBubbleEffects } from './stockBubble';
import { getInflationAdjustedBaseline } from './baselines';
import { getBitcoinAnnualVolatility, getLateFiatBitcoinHedgeRegimeWeight } from './bitcoin';
import {
    BTC_FLOW_PREMIUM_DECAY_DAILY
} from '$lib/game/constants/gameConstants';
import { getEffectiveDailyVolatility } from './updater/dailyVolatility';
import {
    computeNewPrice,
    computeRandomShockForAsset,
    type SingleAssetContext,
    updateBtcUtilizationSmoothedForMeanReversion
} from './updater/priceComputation';

export type { TradableAsset };
export {
    getBtcScarcityUtilizationPremium,
    applyStockExpectedReturnFloor,
    getStockRecoveryDailyReturn,
    decayStructuralRegimeShifts,
    applyDepressedStockNetDailyReturnFloor
} from './assetReturns';

const BOND_DURATION = 7;
const MIN_ASSET_PRICE_FIAT = 0.01;
const MIN_ASSET_PRICE_BTC = 1e-8;

const HIGH_INFLATION_THRESHOLD = 0.08;
const HIGH_INFLATION_BTC_FLOOR_MULTIPLIER = 1.2;

function applyBitcoinExpectedReturnFloor(expectedReturn: number, macro: MacroState): number {
    if (!isFiatOrTransitional(macro.monetaryStandard)) return expectedReturn;
    const w = getLateFiatBitcoinHedgeRegimeWeight(macro);
    let result =
        expectedReturn +
        macro.inflationRate * (macro.inflationRate >= HIGH_INFLATION_THRESHOLD ? 0.5 : 0.4) +
        w * macro.inflationRate * 0.32;
    const floorMult = HIGH_INFLATION_BTC_FLOOR_MULTIPLIER + w * 0.48;
    if (macro.inflationRate >= HIGH_INFLATION_THRESHOLD && result < macro.inflationRate * floorMult) {
        result = macro.inflationRate * floorMult;
    }
    return result;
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
    if (asset === 'bitcoin' && isFiatOrTransitional(macro.monetaryStandard)) {
        dailyReturn += (macro.btcFlowPremiumAnnual ?? 0) / 365;
    }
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
        asset === 'bond_index' && ctx.interestRateChange !== 0 ? 1 - ctx.interestRateChange * BOND_DURATION : 1.0;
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
        macro.monetaryStandard === 'bitcoin' && asset !== 'bitcoin' ? MIN_ASSET_PRICE_BTC : MIN_ASSET_PRICE_FIAT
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
        macro.btcFlowPremiumAnnual = (macro.btcFlowPremiumAnnual ?? 0) * BTC_FLOW_PREMIUM_DECAY_DAILY;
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

    const previousInterestRate = macro.previousInterestRateForMarketPricing;
    const interestRateChange = previousInterestRate == null ? 0 : macro.interestRate - previousInterestRate;
    macro.previousInterestRateForMarketPricing = macro.interestRate;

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
