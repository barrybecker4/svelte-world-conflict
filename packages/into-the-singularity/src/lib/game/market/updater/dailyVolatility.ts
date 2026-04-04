import type { MacroState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import type { AssetConfig } from '../assetReturns';
import { getInflationAdjustedBaseline } from '../baselines';
import { getBitcoinAnnualVolatility } from '../bitcoin';
import { RETURN_BTC_BASELINE_PRICE } from '../bitcoin/constants';
import { isFiatOrTransitional } from '../monetaryStandard';

const BTC_BELOW_BASELINE_VOL_MULTIPLIER = 0.6;
const BTC_BELOW_BASELINE_VOL_RATIO_THRESHOLD = 0.8;
const CLUSTER_VOL_MULTIPLIER = 1.5;

/** One cluster day consumed; undefined if cluster was inactive (caller must not write macro). */
function tickVolatilityClusterDay(
    dailyVolatility: number,
    remaining: number | undefined,
    clusterMultiplier: number
): { dailyVolatility: number; nextRemaining?: number } {
    const r = remaining ?? 0;
    if (r <= 0) return { dailyVolatility };
    return {
        dailyVolatility: dailyVolatility * clusterMultiplier,
        nextRemaining: Math.max(0, r - 1)
    };
}

/** Also decrements gold/BTC cluster remaining when active; do not call twice per asset per day. */
export function getEffectiveDailyVolatility(
    asset: TradableAsset,
    config: AssetConfig,
    macro: MacroState,
    currentPrice?: number
): number {
    let annualVolatility = config.volatility;
    if (asset === 'bitcoin') {
        annualVolatility = getBitcoinAnnualVolatility(macro, config.volatility);
        if (currentPrice != null && isFiatOrTransitional(macro.monetaryStandard)) {
            const baseline = getInflationAdjustedBaseline(
                macro,
                macro.initialBitcoinPrice,
                RETURN_BTC_BASELINE_PRICE
            );
            if (baseline > 0 && currentPrice / baseline < BTC_BELOW_BASELINE_VOL_RATIO_THRESHOLD) {
                annualVolatility *= BTC_BELOW_BASELINE_VOL_MULTIPLIER;
            }
        }
    }

    let dailyVolatility = annualVolatility / Math.sqrt(365);
    if (asset === 'gold') {
        const out = tickVolatilityClusterDay(
            dailyVolatility,
            macro.goldVolatilityClusterRemaining,
            CLUSTER_VOL_MULTIPLIER
        );
        dailyVolatility = out.dailyVolatility;
        if (out.nextRemaining !== undefined) macro.goldVolatilityClusterRemaining = out.nextRemaining;
    }
    if (asset === 'bitcoin') {
        const out = tickVolatilityClusterDay(
            dailyVolatility,
            macro.bitcoinVolatilityClusterRemaining,
            CLUSTER_VOL_MULTIPLIER
        );
        dailyVolatility = out.dailyVolatility;
        if (out.nextRemaining !== undefined) macro.bitcoinVolatilityClusterRemaining = out.nextRemaining;
    }
    return dailyVolatility;
}
