import type { MacroState } from '$lib/game/types';
import { getInflationAdjustedBaseline } from '$lib/game/market/baselines';

export const CORPORATE_TAX_FLAT_RATE = 0.15;
export const CORPORATE_ANNUAL_BASE_FEE = 5_000_000;

export type CorporateTaxPolicy = 'flat' | 'progressive';

/** Progressive brackets: [threshold (real), rate]. Inflation-indexed. */
export const CORPORATE_TAX_PROGRESSIVE_BRACKETS = [
    { thresholdReal: 50_000_000, rate: 0.1 },
    { thresholdReal: 250_000_000, rate: 0.15 },
    { thresholdReal: 1_000_000_000, rate: 0.25 },
    { thresholdReal: 10_000_000_000, rate: 0.35 },
    { thresholdReal: Infinity, rate: 0.45 }
] as const;

export function getCorporateAnnualBaseFee(macro: MacroState): number {
    return getInflationAdjustedBaseline(macro, macro.corporateAnnualBaseFee, CORPORATE_ANNUAL_BASE_FEE);
}

export function getInflationAdjustedBracketThreshold(
    macro: MacroState,
    thresholdReal: number
): number {
    return getInflationAdjustedBaseline(macro, undefined, thresholdReal);
}

