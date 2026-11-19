import type { MacroState } from '#lib/game/types.js';
import { getInflationAdjustedBaseline } from '../baselines';
import { RETURN_BTC_BASELINE_PRICE } from '../bitcoin/constants';
import { isFiatOrTransitional } from '../monetaryStandard';

const TOTAL_COLLAPSE_EVENT_IDS = new Set(['nuclear_war_extinction', 'humanity_wipeout', 'nuclear_war_collapse']);
export const STOCK_DEPRESSED_RECOVERY_REAL_FLOOR = 0.02;
export const STOCK_DEPRESSED_FLOOR_THRESHOLD = 1.0;
const STOCK_ALWAYS_MIN_REAL_ANNUAL = 0.005;
const BTC_DEPRESSED_RATIO_THRESHOLD = 0.98;
const BTC_DEEPLY_DEPRESSED_RATIO_THRESHOLD = 0.5;
const BTC_CRASH_RATIO_THRESHOLD = 0.2;
const BTC_DEPRESSED_RECOVERY_REAL_ANNUAL = 0.22;
const BTC_CRASH_RECOVERY_REAL_ANNUAL = 0.35;
const BTC_MODERATE_RECOVERY_REAL_ANNUAL = 0.02;

export function isTotalCollapse(macro: MacroState): boolean {
    return macro.activeEvents.some(e => TOTAL_COLLAPSE_EVENT_IDS.has(e.id));
}

export function getStockBaselineInPriceUnits(macro: MacroState): number {
    return getInflationAdjustedBaseline(macro, macro.initialStockIndex, 5000);
}

export function applyDepressedStockNetDailyReturnFloor(
    dailyReturn: number,
    macro: MacroState,
    currentPrice: number
): number {
    if (isTotalCollapse(macro)) return dailyReturn;
    const baseline = getStockBaselineInPriceUnits(macro);
    const priceRatio = baseline > 0 ? currentPrice / baseline : 0;
    const realFloor =
        priceRatio < STOCK_DEPRESSED_FLOOR_THRESHOLD
            ? STOCK_DEPRESSED_RECOVERY_REAL_FLOOR
            : STOCK_ALWAYS_MIN_REAL_ANNUAL;
    const minDaily = (macro.inflationRate + realFloor) / 365;
    return Math.max(dailyReturn, minDaily);
}

function getBitcoinRecoveryRealAnnual(priceRatio: number): number | null {
    if (priceRatio < BTC_CRASH_RATIO_THRESHOLD) return BTC_CRASH_RECOVERY_REAL_ANNUAL;
    if (priceRatio < BTC_DEEPLY_DEPRESSED_RATIO_THRESHOLD) return BTC_DEPRESSED_RECOVERY_REAL_ANNUAL;
    if (priceRatio < BTC_DEPRESSED_RATIO_THRESHOLD) return BTC_MODERATE_RECOVERY_REAL_ANNUAL;
    return null;
}

export function applyBitcoinDepressedDailyReturnFloor(
    dailyReturn: number,
    macro: MacroState,
    currentPrice: number
): number {
    if (!isFiatOrTransitional(macro.monetaryStandard)) return dailyReturn;
    const baseline = getInflationAdjustedBaseline(macro, macro.initialBitcoinPrice, RETURN_BTC_BASELINE_PRICE);
    if (baseline <= 0) return dailyReturn;
    const priceRatio = currentPrice / baseline;
    const recoveryRealAnnual = getBitcoinRecoveryRealAnnual(priceRatio);
    if (recoveryRealAnnual == null) return dailyReturn;
    const minDaily = (macro.inflationRate + recoveryRealAnnual) / 365;
    return Math.max(dailyReturn, minDaily);
}
