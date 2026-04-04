import type { MacroState } from '$lib/game/types';
import { getInflationAdjustedBaseline } from '../baselines';
import { RETURN_BTC_BASELINE_PRICE } from '../bitcoin/constants';
import { isFiatOrTransitional } from '../monetaryStandard';

const BTC_BELOW_BASELINE_MAX_NEGATIVE_DAILY_SHOCK = -0.02;
const BTC_DEEPLY_DEPRESSED_MAX_NEGATIVE_SHOCK = -0.01;
const BTC_CRASH_MAX_NEGATIVE_SHOCK = -0.005;

export function applyBitcoinNegativeShockCap(
    baseShock: number,
    macro: MacroState,
    currentBitcoinPrice?: number
): number {
    if (currentBitcoinPrice == null) return baseShock;
    if (!isFiatOrTransitional(macro.monetaryStandard)) return baseShock;
    if (baseShock >= 0) return baseShock;

    const baseline = getInflationAdjustedBaseline(macro, macro.initialBitcoinPrice, RETURN_BTC_BASELINE_PRICE);
    if (baseline <= 0 || currentBitcoinPrice >= baseline) return baseShock;

    const ratio = currentBitcoinPrice / baseline;
    const cap = getNegativeShockCapForPriceRatio(ratio);
    return Math.max(baseShock, cap);
}

export function getNegativeShockCapForPriceRatio(priceRatio: number): number {
    if (priceRatio < 0.2) return BTC_CRASH_MAX_NEGATIVE_SHOCK;
    if (priceRatio < 0.5) return BTC_DEEPLY_DEPRESSED_MAX_NEGATIVE_SHOCK;
    return BTC_BELOW_BASELINE_MAX_NEGATIVE_DAILY_SHOCK;
}
