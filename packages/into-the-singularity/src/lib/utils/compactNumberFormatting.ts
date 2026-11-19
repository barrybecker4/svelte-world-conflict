/**
 * Format a number for display with M, B, T and short-scale suffixes through vigintillion.
 * Uses two decimal places when the scaled mantissa is in [1, 1000); comma-style for scaled ≥ 1000.
 */

import { formatShortScaleCoefficient, SHORT_SCALE_SUFFIX_TIERS } from '#lib/utils/shortScaleSuffixTiers.js';

export type { CurrencyScaleTooltipMode } from 'shared-ui/utils/currencyScaleTooltip';
export {
    getCompactNumberTooltip,
    getCurrencyScaleTooltip,
    getUsdFiatScaleTooltip
} from 'shared-ui/utils/currencyScaleTooltip';

export function formatCompactNumber(value: number | null | undefined): string {
    if (value == null || isNaN(value) || value < 0) return '0';
    const v = value;
    for (const { divisor, suffix } of SHORT_SCALE_SUFFIX_TIERS) {
        if (v >= divisor) {
            const scaled = v / divisor;
            return `${formatShortScaleCoefficient(scaled)}${suffix}`;
        }
    }
    if (v >= 1000) {
        return Math.round(v).toLocaleString('en-US', { maximumFractionDigits: 0 });
    }
    return String(Math.round(v));
}

/**
 * Format a currency amount in compact form ($4.88B, $576.48T) without macro/mode.
 * Use for charts, server messages, or when fiat compact display is desired.
 */
export function formatCompactCurrency(amount: number | null | undefined): string {
    if (amount == null || isNaN(amount)) return '$0';
    if (amount === 0) return '$0';
    return `$${formatCompactNumber(amount)}`;
}

/**
 * Format currency for chart y-axis and tooltips: commas for values >= 1000, M/B/T/… for very large.
 * Use for LineChart yAxisFormat/rightAxisFormat so labels and tooltips are readable.
 */
export function formatChartCurrency(value: number | null | undefined): string {
    if (value == null || isNaN(value)) return '$0.00';
    const v = value;
    for (const { divisor, suffix } of SHORT_SCALE_SUFFIX_TIERS) {
        if (v >= divisor) {
            const scaled = v / divisor;
            return `$${formatShortScaleCoefficient(scaled)}${suffix}`;
        }
    }
    if (v >= 1000) {
        return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    return `$${v.toFixed(2)}`;
}
