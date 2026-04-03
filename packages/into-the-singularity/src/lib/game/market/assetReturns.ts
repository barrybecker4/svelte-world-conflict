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
import { decayStructuralRegimeShifts, getStructuralRegimeMultiplier } from './returns/structuralRegimeReturns';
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

const STOCK_DEPRESSED_THRESHOLD = 0.2;
const STOCK_RECOVERY_MAX_ANNUAL = 0.12;
const STOCK_MODERATE_RECOVERY_CEILING = 0.8;
const STOCK_MODERATE_RECOVERY_MAX_ANNUAL = 0.03;
const MIN_STOCK_EXPECTED_ANNUAL_PREMIUM = 0.01;

/**
 * Apply minimum expected annual return floor for stocks when not in total collapse.
 * Exported for unit tests and used by MarketUpdater.
 */
export function applyStockExpectedReturnFloor(expectedReturn: number, macro: MacroState): number {
    if (isTotalCollapse(macro)) return expectedReturn;
    return Math.max(expectedReturn, macro.inflationRate + MIN_STOCK_EXPECTED_ANNUAL_PREMIUM);
}

/**
 * Daily return contribution from depressed-stock recovery (0 when not depressed or in total collapse).
 * Exported for unit tests.
 */
export function getStockRecoveryDailyReturn(macro: MacroState, currentPrice: number): number {
    if (isTotalCollapse(macro)) return 0;
    const baseline = getStockBaselineInPriceUnits(macro);
    const priceRatio = baseline > 0 ? currentPrice / baseline : 0;

    if (priceRatio < STOCK_DEPRESSED_THRESHOLD) {
        const recoveryAnnual = STOCK_RECOVERY_MAX_ANNUAL * (1 - priceRatio / STOCK_DEPRESSED_THRESHOLD);
        return recoveryAnnual / 365;
    }
    if (priceRatio < STOCK_MODERATE_RECOVERY_CEILING) {
        const bandWidth = STOCK_MODERATE_RECOVERY_CEILING - STOCK_DEPRESSED_THRESHOLD;
        const recoveryAnnual =
            (STOCK_MODERATE_RECOVERY_MAX_ANNUAL * (STOCK_MODERATE_RECOVERY_CEILING - priceRatio)) / bandWidth;
        return recoveryAnnual / 365;
    }
    return 0;
}

export { getEventReturnModifiers };
export { getStructuralRegimeMultiplier };
export { decayStructuralRegimeShifts };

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
    const adjustment = calculateTradableReturnAdjustment(asset, macro, currentPrice, gameDate);
    const regimeMultiplier = getStructuralRegimeMultiplier(asset, macro);
    return baseReturn + adjustment + regimeMultiplier;
}
