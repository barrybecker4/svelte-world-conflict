import type { MacroState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import { normalRandom } from '../correlations';

const TAIL_EVENT_PROBABILITY = 0.001;
const TAIL_EVENT_MAGNITUDE = 3;
const GOLD_VOLATILITY_CLUSTER_DAYS = 7;

export function applyTailEvent(
    baseShock: number,
    macro: MacroState,
    dailyVolatility: number
): number {
    if (Math.random() >= TAIL_EVENT_PROBABILITY) return baseShock;
    const tailSign = macro.fearIndex > 60 && Math.random() < 0.7 ? -1 : Math.sign(normalRandom());
    return (tailSign || 1) * Math.abs(normalRandom()) * dailyVolatility * TAIL_EVENT_MAGNITUDE;
}

export function triggerVolatilityCluster(
    macro: MacroState,
    asset: TradableAsset,
    bitcoinVolatilityClusterDays: number
): void {
    if (asset === 'gold') macro.goldVolatilityClusterRemaining = GOLD_VOLATILITY_CLUSTER_DAYS;
    if (asset === 'bitcoin') macro.bitcoinVolatilityClusterRemaining = bitcoinVolatilityClusterDays;
}
