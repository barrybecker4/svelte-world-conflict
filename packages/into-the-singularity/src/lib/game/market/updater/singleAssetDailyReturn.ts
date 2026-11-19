import type { MacroState } from '#lib/game/types.js';
import type { TradableAsset } from '#lib/game/types/events/index.js';
import {
    calculateExpectedReturn,
    getEventReturnModifiers,
    applyStockExpectedReturnFloor,
    getStockRecoveryDailyReturn,
    applyDepressedStockNetDailyReturnFloor,
    applyBitcoinDepressedDailyReturnFloor
} from '../assetReturns';
import { ASSET_CONFIGS } from '../config';
import { updateStockBubbleState, applyStockBubbleEffects } from '../stockBubble';
import { getInflationAdjustedBaseline } from '../baselines';
import { getLateFiatBitcoinHedgeRegimeWeight } from '../bitcoin';
import { RETURN_BTC_BASELINE_PRICE } from '../bitcoin/constants';
import { isFiatOrTransitional } from '../monetaryStandard';
import type { SingleAssetContext } from './priceComputation';

const BOND_DURATION = 7;
const HIGH_INFLATION_THRESHOLD = 0.08;
const HIGH_INFLATION_BTC_FLOOR_MULTIPLIER = 1.2;

export function applyBitcoinExpectedReturnFloor(expectedReturn: number, macro: MacroState): number {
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

export function bondDurationMultiplier(asset: TradableAsset, ctx: SingleAssetContext): number {
    return asset === 'bond_index' && ctx.interestRateChange !== 0 ? 1 - ctx.interestRateChange * BOND_DURATION : 1.0;
}

function computeBaseExpectedDailyReturn(
    asset: TradableAsset,
    macro: MacroState,
    currentPrice: number,
    now: Date,
    ctx: SingleAssetContext
): number {
    let expectedReturn = calculateExpectedReturn(
        asset,
        macro,
        currentPrice,
        now,
        ASSET_CONFIGS,
        ctx.simulationDaysElapsed
    );
    if (asset === 'stock_index') expectedReturn = applyStockExpectedReturnFloor(expectedReturn, macro);
    if (asset === 'bitcoin') expectedReturn = applyBitcoinExpectedReturnFloor(expectedReturn, macro);

    let dailyReturn = expectedReturn / 365;
    if (asset === 'bitcoin' && isFiatOrTransitional(macro.monetaryStandard)) {
        dailyReturn += (macro.btcFlowPremiumAnnual ?? 0) / 365;
    }
    if (asset === 'bitcoin' && macro.marketSentiment > 0.6 && macro.bitcoinAdoption > 20) {
        dailyReturn += 0.0002;
    }
    return dailyReturn;
}

function applyStockBubbleToDailyReturn(
    dailyReturn: number,
    macro: MacroState,
    currentPrice: number
): { dailyReturn: number; burstMultiplier: number } {
    const bubbleEffects = applyStockBubbleEffects(dailyReturn, macro, currentPrice);
    return { dailyReturn: bubbleEffects.dailyReturn, burstMultiplier: bubbleEffects.burstMultiplier };
}

function applyStockMeanReversionToDailyReturn(
    asset: TradableAsset,
    dailyReturn: number,
    macro: MacroState,
    currentPrice: number
): number {
    if (asset !== 'stock_index') return dailyReturn;
    return dailyReturn + getStockRecoveryDailyReturn(macro, currentPrice);
}

function applyCorrelationBreakdownToDailyReturn(
    asset: TradableAsset,
    dailyReturn: number,
    ctx: SingleAssetContext
): number {
    if (ctx.isCorrelationBreakdown && (asset === 'stock_index' || asset === 'bond_index')) {
        return dailyReturn + ctx.correlationShock;
    }
    return dailyReturn;
}

export function computePreShockDailyReturn(
    asset: TradableAsset,
    macro: MacroState,
    currentPrice: number,
    now: Date,
    ctx: SingleAssetContext
): { dailyReturn: number; burstMultiplier: number } {
    if (asset === 'stock_index') updateStockBubbleState(macro, currentPrice);

    let dailyReturn = computeBaseExpectedDailyReturn(asset, macro, currentPrice, now, ctx);
    dailyReturn = applyStockMeanReversionToDailyReturn(asset, dailyReturn, macro, currentPrice);
    let burstMultiplier = 1;
    if (asset === 'stock_index') {
        const bubble = applyStockBubbleToDailyReturn(dailyReturn, macro, currentPrice);
        dailyReturn = bubble.dailyReturn;
        burstMultiplier = bubble.burstMultiplier;
    }
    dailyReturn += getEventReturnModifiers(asset, macro, now);
    if (asset === 'stock_index') {
        dailyReturn = applyDepressedStockNetDailyReturnFloor(dailyReturn, macro, currentPrice);
    }
    if (asset === 'bitcoin') {
        dailyReturn = applyBitcoinDepressedDailyReturnFloor(dailyReturn, macro, currentPrice);
    }
    dailyReturn = applyCorrelationBreakdownToDailyReturn(asset, dailyReturn, ctx);
    return { dailyReturn, burstMultiplier };
}

export function blendBitcoinSpotAgainstNew(
    macro: MacroState,
    currentPrice: number,
    newPrice: number,
    minPrice: number
): number {
    let blendOld = 0.2;
    if (isFiatOrTransitional(macro.monetaryStandard)) {
        const baseline = getInflationAdjustedBaseline(macro, macro.initialBitcoinPrice, RETURN_BTC_BASELINE_PRICE);
        if (baseline > 0) {
            const ratio = currentPrice / baseline;
            if (ratio < 0.5) blendOld = 0.1;
        }
    }
    return Math.max(minPrice, currentPrice * blendOld + newPrice * (1 - blendOld));
}
