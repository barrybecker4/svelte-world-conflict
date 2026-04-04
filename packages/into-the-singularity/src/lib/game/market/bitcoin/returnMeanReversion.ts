import type { MacroState } from '$lib/game/types';
import { isFiatOrTransitional } from '../monetaryStandard';
import { getCompanyBtcUtilization } from './btcAllocableSupply';
import {
    RETURN_BTC_BELOW_BASELINE_PULL_CAP_ANNUAL,
    RETURN_BTC_MEAN_REVERSION_RATIO_THRESHOLD,
    RETURN_BTC_MEAN_REVERSION_CAP,
    RETURN_BTC_MEAN_REVERSION_SLOPE,
    RETURN_MEAN_REVERSION_UTILIZATION_THRESHOLD,
    RETURN_MEAN_REVERSION_UTILIZATION_BLEND
} from './constants';

export function computeBtcMeanReversion(macro: MacroState, btcPriceRatio: number): number {
    let meanReversion =
        btcPriceRatio > RETURN_BTC_MEAN_REVERSION_RATIO_THRESHOLD
            ? Math.max(
                  RETURN_BTC_MEAN_REVERSION_CAP,
                  RETURN_BTC_MEAN_REVERSION_SLOPE * (btcPriceRatio - RETURN_BTC_MEAN_REVERSION_RATIO_THRESHOLD)
              )
            : 0;
    if (isFiatOrTransitional(macro.monetaryStandard) && btcPriceRatio < 1 && btcPriceRatio > 0) {
        const shortfall = 1 - btcPriceRatio;
        meanReversion += Math.min(RETURN_BTC_BELOW_BASELINE_PULL_CAP_ANNUAL, shortfall * 0.3);
    }
    const utilization = getCompanyBtcUtilization(macro);
    const effectiveUtilization = macro.btcUtilizationSmoothedForMeanReversion ?? utilization;
    const utilizationBlend = Math.min(
        1,
        Math.max(
            0,
            (effectiveUtilization - RETURN_MEAN_REVERSION_UTILIZATION_THRESHOLD) *
                RETURN_MEAN_REVERSION_UTILIZATION_BLEND
        )
    );
    return meanReversion * (1 - utilizationBlend);
}
