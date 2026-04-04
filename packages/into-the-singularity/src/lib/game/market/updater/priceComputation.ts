import type { MacroState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import { getAssetCorrelation, generateCorrelatedShock } from '../correlations';
import { applyTailEvent, triggerVolatilityCluster } from './tailAndCluster';
import { applyBitcoinNegativeShockCap } from './bitcoinShockCaps';
import { RETURN_MEAN_REVERSION_UTILIZATION_SMOOTH_ALPHA } from '../bitcoin/constants';
import { VOLATILITY_CLUSTER_DAYS } from '../bitcoin/bitcoinVolatility';
import { getCompanyBtcUtilization } from '../bitcoin/btcAllocableSupply';

const LARGE_MOVE_VOL_MULTIPLIER = 2;
const MIN_BOND_PRICE = 10;

export interface SingleAssetContext {
    interestRateChange: number;
    isCorrelationBreakdown: boolean;
    correlationShock: number;
    stockReferenceShock: number;
}

export function computeRandomShockForAsset(
    asset: TradableAsset,
    macro: MacroState,
    dailyVolatility: number,
    context: SingleAssetContext,
    currentBitcoinPrice?: number
): number {
    if (asset === 'stock_index') return context.stockReferenceShock * dailyVolatility;
    const correlation = getAssetCorrelation(asset, 'stock_index', macro);
    let baseShock = generateCorrelatedShock(
        asset,
        'stock_index',
        context.stockReferenceShock,
        correlation,
        dailyVolatility
    );
    if (asset === 'gold' || asset === 'bitcoin') {
        baseShock = applyTailEvent(baseShock, macro, dailyVolatility);
        if (asset === 'bitcoin') {
            baseShock = applyBitcoinNegativeShockCap(baseShock, macro, currentBitcoinPrice);
        }
        if (Math.abs(baseShock) > LARGE_MOVE_VOL_MULTIPLIER * dailyVolatility) {
            triggerVolatilityCluster(macro, asset, VOLATILITY_CLUSTER_DAYS);
        }
    }
    return baseShock;
}

export function computeNewPrice(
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

export function updateBtcUtilizationSmoothedForMeanReversion(macro: MacroState): void {
    if (macro.monetaryStandard === 'bitcoin') return;
    const currentUtil = getCompanyBtcUtilization(macro);
    const previous = macro.btcUtilizationSmoothedForMeanReversion;
    if (previous == null) {
        macro.btcUtilizationSmoothedForMeanReversion = currentUtil;
        return;
    }
    macro.btcUtilizationSmoothedForMeanReversion =
        previous + RETURN_MEAN_REVERSION_UTILIZATION_SMOOTH_ALPHA * (currentUtil - previous);
}
