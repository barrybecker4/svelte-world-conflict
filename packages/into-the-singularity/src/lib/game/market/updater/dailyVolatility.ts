import type { MacroState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import type { AssetConfig } from '../assetReturns';
import { getInflationAdjustedBaseline } from '../baselines';
import { getBitcoinAnnualVolatility } from '../bitcoin';
import { isFiatOrTransitional } from '../monetaryStandard';

const BTC_BELOW_BASELINE_VOL_MULTIPLIER = 0.6;
const BTC_BELOW_BASELINE_VOL_RATIO_THRESHOLD = 0.8;
const CLUSTER_VOL_MULTIPLIER = 1.5;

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
            const baseline = getInflationAdjustedBaseline(macro, macro.initialBitcoinPrice, 100_000);
            if (baseline > 0 && currentPrice / baseline < BTC_BELOW_BASELINE_VOL_RATIO_THRESHOLD) {
                annualVolatility *= BTC_BELOW_BASELINE_VOL_MULTIPLIER;
            }
        }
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
    return dailyVolatility;
}
