import type { MacroState } from '$lib/game/types';
import { isFiatOrTransitional } from '../monetaryStandard';
import { getCompanyBtcUtilization } from './btcAllocableSupply';
import {
    RETURN_BTC_BELOW_BASELINE_PULL_CAP_ANNUAL,
    RETURN_BTC_MEAN_REVERSION_RATIO_THRESHOLD,
    RETURN_BTC_MEAN_REVERSION_CAP,
    RETURN_BTC_MEAN_REVERSION_SLOPE,
    RETURN_BTC_MEAN_REVERSION_LINEAR_EXCESS_RANGE,
    RETURN_BTC_MEAN_REVERSION_STEEP_SLOPE,
    RETURN_MEAN_REVERSION_UTILIZATION_THRESHOLD,
    RETURN_MEAN_REVERSION_UTILIZATION_BLEND
} from './constants';

function highSideMeanReversionAnnual(btcPriceRatio: number): number {
    if (btcPriceRatio <= RETURN_BTC_MEAN_REVERSION_RATIO_THRESHOLD) return 0;
    const excess = btcPriceRatio - RETURN_BTC_MEAN_REVERSION_RATIO_THRESHOLD;
    const linearSpan = Math.min(excess, RETURN_BTC_MEAN_REVERSION_LINEAR_EXCESS_RANGE);
    const steepExcess = Math.max(0, excess - RETURN_BTC_MEAN_REVERSION_LINEAR_EXCESS_RANGE);
    const raw =
        RETURN_BTC_MEAN_REVERSION_SLOPE * linearSpan + RETURN_BTC_MEAN_REVERSION_STEEP_SLOPE * steepExcess;
    return Math.max(RETURN_BTC_MEAN_REVERSION_CAP, raw);
}

export function computeBtcMeanReversion(macro: MacroState, btcPriceRatio: number): number {
    let meanReversion = highSideMeanReversionAnnual(btcPriceRatio);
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
