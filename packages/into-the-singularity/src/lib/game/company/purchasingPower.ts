/**
 * Purchasing power adjustment for nominal dollar amounts.
 * Aligns fixed-dollar constants (R&D per quality point, marketing per brand point, patent cost)
 * with inflation under fiat and deflation under Bitcoin, matching getEffectiveHumanSalary logic.
 */

import type { Company, MacroState } from '$lib/game/types';
import {
    MIN_SHARE_PRICE_BTC_BANKRUPTCY,
    MIN_SHARE_PRICE_BTC_WARNING
} from '$lib/game/constants/bitcoinConstants';
import { getDayOfYear } from '$lib/game/utils/dateUtils';

/**
 * Baseline share price for the low-price warning. Under Bitcoin standard, if the transition
 * happened in the current year, uses sharePriceAtBtcTransition so we compare to post-transition
 * level; otherwise uses start-of-year valuation/shares.
 */
export function getBaselineSharePriceForWarning(
    company: Company,
    macro: MacroState,
    currentDate: Date
): number {
    const hasValuation =
        (company.valuationAtStartOfYear ?? 0) > 0 && (company.sharesOutstanding ?? 0) > 0;
    const defaultBaseline = hasValuation
        ? (company.valuationAtStartOfYear ?? 0) / (company.sharesOutstanding ?? 1)
        : company.sharePrice;

    if (macro.monetaryStandard !== 'bitcoin') return defaultBaseline;

    const transitionDate = macro.bitcoinStandardTransitionDate;
    if (
        transitionDate != null &&
        company.sharePriceAtBtcTransition != null &&
        (company.sharesOutstanding ?? 0) > 0
    ) {
        const t = transitionDate instanceof Date ? transitionDate : new Date(transitionDate as string);
        if (currentDate.getFullYear() === t.getFullYear()) {
            return company.sharePriceAtBtcTransition;
        }
    }
    return defaultBaseline;
}

/**
 * Deflation-adjusted baseline for the low-price warning under Bitcoin standard.
 * So that unchanged real value (nominal price falling with deflation) does not trigger a warning.
 * Under fiat/transitional returns the same as getBaselineSharePriceForWarning.
 */
export function getDeflationAdjustedBaselineSharePriceForWarning(
    company: Company,
    macro: MacroState,
    currentDate: Date
): number {
    const baseline = getBaselineSharePriceForWarning(company, macro, currentDate);
    if (macro.monetaryStandard !== 'bitcoin' || baseline <= 0) return baseline;
    const r = macro.btcDeflationRate ?? 0;
    if (r <= 0) return baseline;
    const dayOfYear = getDayOfYear(currentDate);
    const fractionOfYear = (dayOfYear - 1) / 365;
    return baseline * Math.pow(1 - r, fractionOfYear);
}

/** Multiplier for base-dollar constants: under inflation, costs rise; under deflation, costs fall. */
export function getPurchasingPowerMultiplier(macro: MacroState): number {
    if (macro.monetaryStandard === 'fiat' || macro.monetaryStandard === 'transitional') {
        return 1 + macro.cumulativeInflation;
    }
    return Math.pow(1 - (macro.btcDeflationRate ?? 0), macro.yearsOnBtcStandard ?? 0);
}

/**
 * Effective minimum share price (BTC) for bankruptcy under Bitcoin standard.
 * Scales with cumulative deflation so we do not delist when nominal price is small but real value is substantial.
 */
export function getMinSharePriceBtcBankruptcy(macro: MacroState): number {
    if (macro.monetaryStandard !== 'bitcoin') return MIN_SHARE_PRICE_BTC_BANKRUPTCY;
    return MIN_SHARE_PRICE_BTC_BANKRUPTCY * getPurchasingPowerMultiplier(macro);
}

/**
 * Effective minimum share price (BTC) for low-price warning under Bitcoin standard.
 * Scales with cumulative deflation to match bankruptcy floor semantics.
 */
export function getMinSharePriceBtcWarning(macro: MacroState): number {
    if (macro.monetaryStandard !== 'bitcoin') return MIN_SHARE_PRICE_BTC_WARNING;
    return MIN_SHARE_PRICE_BTC_WARNING * getPurchasingPowerMultiplier(macro);
}
