import type { MacroState } from '#lib/game/types.js';
import { getInflationAdjustedBaseline } from '../baselines';
import { RETURN_BTC_BASELINE_PRICE } from '../bitcoin/constants';
import { isFiatOrTransitional } from '../monetaryStandard';

const BTC_BELOW_BASELINE_MAX_NEGATIVE_DAILY_SHOCK = -0.02;
const BTC_DEEPLY_DEPRESSED_MAX_NEGATIVE_SHOCK = -0.01;
const BTC_CRASH_MAX_NEGATIVE_SHOCK = -0.005;

/** When price is above baseline (ratio >= 1), floor for negative daily shocks (less negative = smaller daily drop). */
const BTC_ABOVE_BASELINE_SHOCK_CAP_MODERATE = -0.038;
const BTC_ABOVE_BASELINE_SHOCK_CAP_STRETCHED = -0.024;
const BTC_ABOVE_BASELINE_SHOCK_CAP_EXTREME = -0.017;

export function getNegativeShockCapAboveBaseline(priceToBaselineRatio: number): number | null {
    if (priceToBaselineRatio < 3) return null;
    if (priceToBaselineRatio < 6) return BTC_ABOVE_BASELINE_SHOCK_CAP_MODERATE;
    if (priceToBaselineRatio < 12) return BTC_ABOVE_BASELINE_SHOCK_CAP_STRETCHED;
    return BTC_ABOVE_BASELINE_SHOCK_CAP_EXTREME;
}

export function applyBitcoinNegativeShockCap(
    baseShock: number,
    macro: MacroState,
    currentBitcoinPrice?: number
): number {
    if (currentBitcoinPrice == null) return baseShock;
    if (!isFiatOrTransitional(macro.monetaryStandard)) return baseShock;
    if (baseShock >= 0) return baseShock;

    const baseline = getInflationAdjustedBaseline(macro, macro.initialBitcoinPrice, RETURN_BTC_BASELINE_PRICE);
    if (baseline <= 0) return baseShock;

    const ratio = currentBitcoinPrice / baseline;
    if (currentBitcoinPrice < baseline) {
        const cap = getNegativeShockCapForPriceRatio(ratio);
        return Math.max(baseShock, cap);
    }

    const aboveCap = getNegativeShockCapAboveBaseline(ratio);
    if (aboveCap != null) return Math.max(baseShock, aboveCap);
    return baseShock;
}

export function getNegativeShockCapForPriceRatio(priceRatio: number): number {
    if (priceRatio < 0.2) return BTC_CRASH_MAX_NEGATIVE_SHOCK;
    if (priceRatio < 0.5) return BTC_DEEPLY_DEPRESSED_MAX_NEGATIVE_SHOCK;
    return BTC_BELOW_BASELINE_MAX_NEGATIVE_DAILY_SHOCK;
}
