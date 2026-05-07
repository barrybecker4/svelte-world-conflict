// Market price simulation and updates

import type { GameState, MacroState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import { getEffectiveSimulationPacingDays } from '$lib/game/utils/simulationPacingDays';
import { TRADABLE_ASSETS } from './assetKeys';
import { normalRandom, updateCorrelationState } from './correlations';
import { ASSET_CONFIGS } from './config';
import { getBitcoinAnnualVolatility } from './bitcoin';
import { type SingleAssetContext, updateBtcUtilizationSmoothedForMeanReversion } from './updater/priceComputation';
import { updateSingleAssetPrice } from './updater/singleAssetPriceUpdate';

export type { TradableAsset };
export {
    getBtcScarcityUtilizationPremium,
    applyStockExpectedReturnFloor,
    getStockRecoveryDailyReturn,
    decayStructuralRegimeShifts,
    applyDepressedStockNetDailyReturnFloor
} from './assetReturns';

export { getAssetName } from './assetLabels';
export { applyBitcoinExpectedReturnFloor } from './updater/singleAssetPriceUpdate';

/**
 * Update market prices for all assets
 * Called daily in simulation
 */
export function updateMarketPrices(macro: MacroState, currentDate: Date, pacingSource?: Partial<GameState>): void {
    updateBtcUtilizationSmoothedForMeanReversion(macro);

    const simulationDaysElapsed =
        pacingSource?.config?.startDate != null && pacingSource.currentDate != null
            ? getEffectiveSimulationPacingDays(
                  pacingSource as Pick<GameState, 'currentDate' | 'config' | 'tickCount'>
              )
            : undefined;

    const previousInterestRate = macro.previousInterestRateForMarketPricing;
    const interestRateChange = previousInterestRate == null ? 0 : macro.interestRate - previousInterestRate;
    macro.previousInterestRateForMarketPricing = macro.interestRate;

    const { isCorrelationBreakdown, correlationShock } = updateCorrelationState(macro);
    const ctx: SingleAssetContext = {
        interestRateChange,
        isCorrelationBreakdown,
        correlationShock,
        stockReferenceShock: normalRandom(),
        simulationDaysElapsed
    };

    for (const asset of TRADABLE_ASSETS) {
        updateSingleAssetPrice(asset, macro, currentDate, ctx);
    }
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
