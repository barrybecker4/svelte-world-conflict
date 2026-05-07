// Asset expected return calculations

import type { MacroState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import { getBtcScarcityUtilizationPremium } from './bitcoin';
import {
    getStockBaselineInPriceUnits,
    isTotalCollapse,
    STOCK_DEPRESSED_FLOOR_THRESHOLD,
    STOCK_DEPRESSED_RECOVERY_REAL_FLOOR,
    applyBitcoinDepressedDailyReturnFloor,
    applyDepressedStockNetDailyReturnFloor
} from './returns/returnFloors';
import { getEventReturnModifiers } from './returns/eventReturnModifiers';
import {
    decayStructuralRegimeShifts,
    getPostBtcDriftContribution,
    getStructuralRegimeMultiplier
} from './returns/structuralRegimeReturns';
import { calculateTradableReturnAdjustment } from './returns/assetAdjustments';

export { getBtcScarcityUtilizationPremium };
export {
    applyBitcoinDepressedDailyReturnFloor,
    applyDepressedStockNetDailyReturnFloor,
    getStockBaselineInPriceUnits,
    isTotalCollapse,
    STOCK_DEPRESSED_FLOOR_THRESHOLD,
    STOCK_DEPRESSED_RECOVERY_REAL_FLOOR
} from './returns/returnFloors';

export interface AssetConfig {
    name: string;
    volatility: number;
    baseReturn: number | ((macro: MacroState) => number);
}

const STOCK_MEAN_REVERSION_SPEED = 0.28;
const STOCK_MEAN_REVERSION_SHAPE = 0.75;
const STOCK_MEAN_REVERSION_MAX_ANNUAL = 0.14;
const MIN_STOCK_EXPECTED_ANNUAL_PREMIUM = 0.01;

/**
 * Apply minimum expected annual return floor for stocks when not in total collapse.
 * Exported for unit tests and used by MarketUpdater.
 */
export function applyStockExpectedReturnFloor(expectedReturn: number, macro: MacroState): number {
    if (isTotalCollapse(macro)) return expectedReturn;
    return Math.max(expectedReturn, macro.inflationRate + MIN_STOCK_EXPECTED_ANNUAL_PREMIUM);
}

function computeStockMeanReversionAnnualFromRatio(priceRatio: number): number {
    if (priceRatio >= 1) return 0;
    const shortfall = 1 - priceRatio;
    const annual = STOCK_MEAN_REVERSION_SPEED * Math.pow(shortfall, STOCK_MEAN_REVERSION_SHAPE);
    return Math.min(STOCK_MEAN_REVERSION_MAX_ANNUAL, Math.max(0, annual));
}

/**
 * Daily return contribution from stock mean reversion (0 when at/above baseline or in total collapse).
 * Exported for unit tests.
 */
export function getStockRecoveryDailyReturn(macro: MacroState, currentPrice: number): number {
    if (isTotalCollapse(macro)) return 0;
    const baseline = getStockBaselineInPriceUnits(macro);
    if (baseline <= 0) return 0;
    const priceRatio = currentPrice / baseline;
    return computeStockMeanReversionAnnualFromRatio(priceRatio) / 365;
}

export { getEventReturnModifiers };
export { getStructuralRegimeMultiplier };
export { decayStructuralRegimeShifts };
export { getPostBtcDriftContribution };

/**
 * Calculate expected annual return for an asset
 */
export function calculateExpectedReturn(
    asset: TradableAsset,
    macro: MacroState,
    currentPrice: number,
    gameDate: Date,
    assetConfigs: Record<TradableAsset, AssetConfig>,
    simulationDaysElapsed?: number
): number {
    const config = assetConfigs[asset];
    const baseReturn = typeof config.baseReturn === 'function' ? config.baseReturn(macro) : config.baseReturn;
    const adjustment = calculateTradableReturnAdjustment(
        asset,
        macro,
        currentPrice,
        gameDate,
        simulationDaysElapsed
    );
    const regimeMultiplier = getStructuralRegimeMultiplier(asset, macro);
    const postBtcDriftContribution = getPostBtcDriftContribution(asset, macro);
    return baseReturn + adjustment + regimeMultiplier + postBtcDriftContribution;
}
