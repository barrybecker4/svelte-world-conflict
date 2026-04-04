/**
 * Format a number for display with M, B, T, Q, P, S suffixes.
 * Uses 2 decimal places when scaled value is in [1, 1000); comma-style for scaled >= 1000.
 * Tier is determined from the raw value so e.g. 1234e9 stays as 1,234B not 1.23T.
 */
export function formatCompactNumber(value: number | null | undefined): string {
    if (value == null || isNaN(value) || value < 0) return '0';
    const v = value;
    if (v >= 1e21) {
        const sx = v / 1e21;
        const s = sx >= 1000 ? sx.toLocaleString(undefined, { maximumFractionDigits: 0 }) : sx.toFixed(2);
        return `${s}S`;
    }
    if (v >= 1e18) {
        const p = v / 1e18;
        const s = p >= 1000 ? p.toLocaleString(undefined, { maximumFractionDigits: 0 }) : p.toFixed(2);
        return `${s}P`;
    }
    if (v >= 1e15) {
        const q = v / 1e15;
        const s = q >= 1000 ? q.toLocaleString(undefined, { maximumFractionDigits: 0 }) : q.toFixed(2);
        return `${s}Q`;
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
 * Format currency for chart y-axis and tooltips: commas for values >= 1000, M/B/T/Q/P/S for very large.
 * Use for LineChart yAxisFormat/rightAxisFormat so labels and tooltips are readable.
 */
export function formatChartCurrency(value: number | null | undefined): string {
    if (value == null || isNaN(value)) return '$0.00';
    const v = value;
    if (v >= 1e21) {
        const sx = v / 1e21;
        const s = sx >= 1000 ? sx.toLocaleString(undefined, { maximumFractionDigits: 0 }) : sx.toFixed(2);
        return `$${s}S`;
    }
    if (v >= 1e18) {
        const p = v / 1e18;
        const s = p >= 1000 ? p.toLocaleString(undefined, { maximumFractionDigits: 0 }) : p.toFixed(2);
        return `$${s}P`;
    }
    if (v >= 1e15) {
        const q = v / 1e15;
        const s = q >= 1000 ? q.toLocaleString(undefined, { maximumFractionDigits: 0 }) : q.toFixed(2);
        return `$${s}Q`;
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
