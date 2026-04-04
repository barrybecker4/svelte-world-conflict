/**
 * Format a number for display with M, B, T and two-letter suffixes Qa, Qi, Sx, Sp (quadrillion–septillion).
 * Uses 2 decimal places when scaled value is in [1, 1000); comma-style for scaled >= 1000.
 * Tier is determined from the raw value so e.g. 1234e9 stays as 1,234B not 1.23T.
 */

const SCALE_TIERS: { min: number; label: string }[] = [
    { min: 1e24, label: 'Septillion (10^24)' },
    { min: 1e21, label: 'Sextillion (10^21)' },
    { min: 1e18, label: 'Quintillion (10^18)' },
    { min: 1e15, label: 'Quadrillion (10^15)' },
    { min: 1e12, label: 'Trillion (10^12)' },
    { min: 1e9, label: 'Billion (10^9)' },
    { min: 1e6, label: 'Million (10^6)' },
    { min: 1e3, label: 'Thousand (10^3)' }
];

function scaleTooltipLabel(absValue: number, minTier: number): string | undefined {
    if (!Number.isFinite(absValue) || absValue <= 0) return undefined;
    for (const { min, label } of SCALE_TIERS) {
        if (absValue >= min && min >= minTier) return label;
    }
    return undefined;
}

/** Tooltip for values shown with formatCompactNumber / formatCompactCurrency (suffixes from 10^6 up). */
export function getCompactNumberTooltip(value: number | null | undefined): string | undefined {
    if (value == null || !Number.isFinite(value)) return undefined;
    return scaleTooltipLabel(Math.abs(value), 1e6);
}

/**
 * Tooltip for values shown with formatUSD (K/M/B/… from 10^3 up).
 * Use when the display path is CurrencyDisplay.formatUSD, not compact currency.
 */
export function getUsdFiatScaleTooltip(amount: number | null | undefined): string | undefined {
    if (amount == null || !Number.isFinite(amount)) return undefined;
    return scaleTooltipLabel(Math.abs(amount), 1e3);
}

export type CurrencyScaleTooltipMode = 'compact' | 'usdFiat';

/** Picks tooltip to match GameView-style formatCurrency (full USD vs compact fallback). */
export function getCurrencyScaleTooltip(
    amount: number | null | undefined,
    mode: CurrencyScaleTooltipMode
): string | undefined {
    return mode === 'compact' ? getCompactNumberTooltip(amount) : getUsdFiatScaleTooltip(amount);
}

export function formatCompactNumber(value: number | null | undefined): string {
    if (value == null || isNaN(value) || value < 0) return '0';
    const v = value;
    if (v >= 1e24) {
        const sp = v / 1e24;
        const s = sp >= 1000 ? sp.toLocaleString(undefined, { maximumFractionDigits: 0 }) : sp.toFixed(2);
        return `${s}Sp`;
    }
    if (v >= 1e21) {
        const sx = v / 1e21;
        const s = sx >= 1000 ? sx.toLocaleString(undefined, { maximumFractionDigits: 0 }) : sx.toFixed(2);
        return `${s}Sx`;
    }
    if (v >= 1e18) {
        const qi = v / 1e18;
        const s = qi >= 1000 ? qi.toLocaleString(undefined, { maximumFractionDigits: 0 }) : qi.toFixed(2);
        return `${s}Qi`;
    }
    if (v >= 1e15) {
        const qa = v / 1e15;
        const s = qa >= 1000 ? qa.toLocaleString(undefined, { maximumFractionDigits: 0 }) : qa.toFixed(2);
        return `${s}Qa`;
    }
    if (v >= 1e12) {
        const t = v / 1e12;
        const s = t >= 1000 ? t.toLocaleString(undefined, { maximumFractionDigits: 0 }) : t.toFixed(2);
        return `${s}T`;
    }
    if (v >= 1e9) {
        const b = v / 1e9;
        const s = b >= 1000 ? b.toLocaleString(undefined, { maximumFractionDigits: 0 }) : b.toFixed(2);
        return `${s}B`;
    }
    if (v >= 1e6) {
        const m = v / 1e6;
        const s = m >= 1000 ? m.toLocaleString(undefined, { maximumFractionDigits: 0 }) : m.toFixed(2);
        return `${s}M`;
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
 * Format currency for chart y-axis and tooltips: commas for values >= 1000, M/B/T/Qa/Qi/Sx/Sp for very large.
 * Use for LineChart yAxisFormat/rightAxisFormat so labels and tooltips are readable.
 */
export function formatChartCurrency(value: number | null | undefined): string {
    if (value == null || isNaN(value)) return '$0.00';
    const v = value;
    if (v >= 1e24) {
        const sp = v / 1e24;
        const s = sp >= 1000 ? sp.toLocaleString(undefined, { maximumFractionDigits: 0 }) : sp.toFixed(2);
        return `$${s}Sp`;
    }
    if (v >= 1e21) {
        const sx = v / 1e21;
        const s = sx >= 1000 ? sx.toLocaleString(undefined, { maximumFractionDigits: 0 }) : sx.toFixed(2);
        return `$${s}Sx`;
    }
    if (v >= 1e18) {
        const qi = v / 1e18;
        const s = qi >= 1000 ? qi.toLocaleString(undefined, { maximumFractionDigits: 0 }) : qi.toFixed(2);
        return `$${s}Qi`;
    }
    if (v >= 1e15) {
        const qa = v / 1e15;
        const s = qa >= 1000 ? qa.toLocaleString(undefined, { maximumFractionDigits: 0 }) : qa.toFixed(2);
        return `$${s}Qa`;
    }
    if (v >= 1e12) {
        const t = v / 1e12;
        const s = t >= 1000 ? t.toLocaleString(undefined, { maximumFractionDigits: 0 }) : t.toFixed(2);
        return `$${s}T`;
    }
    if (v >= 1e9) {
        const b = v / 1e9;
        const s = b >= 1000 ? b.toLocaleString(undefined, { maximumFractionDigits: 0 }) : b.toFixed(2);
        return `$${s}B`;
    }
    if (v >= 1e6) {
        const m = v / 1e6;
        const s = m >= 1000 ? m.toLocaleString(undefined, { maximumFractionDigits: 0 }) : m.toFixed(2);
        return `$${s}M`;
    }
    if (v >= 1000) {
        return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    return `$${v.toFixed(2)}`;
}
