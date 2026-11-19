/**
 * Purchasing power adjustment for nominal dollar amounts.
 * Aligns fixed-dollar constants (R&D per quality point, marketing per brand point, patent cost)
 * with inflation under fiat and deflation under Bitcoin, matching getEffectiveHumanSalary logic.
 */

import type { Company, MacroState } from '#lib/game/types.js';
import {
    MIN_SHARE_PRICE_BTC_BANKRUPTCY,
    MIN_SHARE_PRICE_BTC_WARNING,
    SHARE_PRICE_WARNING_BASELINE_RATIO
} from '#lib/game/constants/bitcoinConstants.js';
import { getDayOfYear } from '#lib/game/utils/dateUtils.js';

/**
 * Baseline share price for the low-price warning. Under Bitcoin standard, if the transition
 * happened in the current year, uses sharePriceAtBtcTransition so we compare to post-transition
 * level; otherwise uses start-of-year valuation/shares.
 */
export function getBaselineSharePriceForWarning(company: Company, macro: MacroState, currentDate: Date): number {
    const hasValuation = (company.valuationAtStartOfYear ?? 0) > 0 && (company.sharesOutstanding ?? 0) > 0;
    const defaultBaseline = hasValuation
        ? (company.valuationAtStartOfYear ?? 0) / (company.sharesOutstanding ?? 1)
        : company.sharePrice;

    if (macro.monetaryStandard !== 'bitcoin') return defaultBaseline;

    const transitionDate = macro.bitcoinStandardTransitionDate;
    if (transitionDate != null && company.sharePriceAtBtcTransition != null && (company.sharesOutstanding ?? 0) > 0) {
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

/** Tooltip: how base-era dollar costs (R&D, marketing, patents, etc.) scale with macro. Uses getPurchasingPowerMultiplier. */
export function getPurchasingPowerTooltipSentence(macro: MacroState): string {
    const mult = getPurchasingPowerMultiplier(macro);
    if (macro.monetaryStandard === 'fiat' || macro.monetaryStandard === 'transitional') {
        const label = macro.monetaryStandard === 'transitional' ? 'Transitional' : 'Fiat';
        const pct = macro.cumulativeInflation * 100;
        return `${label}: those base-era dollar costs scale with cumulative inflation (×${mult.toFixed(2)}, about +${pct.toFixed(1)}% since the base era).`;
    }
    const r = macro.btcDeflationRate ?? 0;
    const years = macro.yearsOnBtcStandard ?? 0;
    return `Bitcoin standard: those costs fall with cumulative deflation (×${mult.toFixed(4)} after ${years} full years on standard; annual nominal deflation ≈ ${(r * 100).toFixed(1)}%).`;
}

/** Share price tooltip: valuation/shares line with optional BTC numeraire. */
export function getSharePriceTooltipCoreExplanation(company: Company, macro: MacroState | null): string {
    const shares = company.sharesOutstanding ?? 0;
    const sharePhrase =
        shares > 0
            ? `Calculated as valuation divided by ${shares.toLocaleString()} shares outstanding.`
            : 'Calculated as valuation divided by shares outstanding.';
    let s = `The current market price per share of your company's stock. ${sharePhrase}`;
    if (macro?.monetaryStandard === 'bitcoin') {
        s += ' Denominated in BTC.';
    }
    return s;
}

/**
 * Bitcoin-only supplement: transition anchor (sharePriceAtBtcTransition), deflation-adjusted warning baseline,
 * and purchasing-power-scaled nominal warning floor.
 */
export function getSharePriceMonetaryTooltipSupplement(
    company: Company,
    macro: MacroState,
    currentDate: Date,
    formatSharePrice: (price: number) => string
): string {
    if (macro.monetaryStandard !== 'bitcoin') return '';

    const parts: string[] = [];
    const transitionDate = macro.bitcoinStandardTransitionDate;
    if (transitionDate != null && company.sharePriceAtBtcTransition != null) {
        const t = transitionDate instanceof Date ? transitionDate : new Date(transitionDate as string);
        const y = t.getFullYear();
        parts.push(
            `At Bitcoin standard transition (${y}), share price was rebased to ${formatSharePrice(company.sharePriceAtBtcTransition)} BTC/share; earlier chart history may be in USD.`
        );
    }

    const adjBaseline = getDeflationAdjustedBaselineSharePriceForWarning(company, macro, currentDate);
    if (adjBaseline > 0) {
        const ratioPct = Math.round(SHARE_PRICE_WARNING_BASELINE_RATIO * 100);
        parts.push(
            `Stock warnings compare your price to a deflation-adjusted baseline near ${formatSharePrice(adjBaseline)} BTC/share; falling below ${ratioPct}% of that triggers a warning.`
        );
    }

    const minW = getMinSharePriceBtcWarning(macro);
    parts.push(
        `The nominal low-price warning threshold scales with purchasing power and is about ${formatSharePrice(minW)} BTC/share.`
    );

    return parts.join(' ');
}
