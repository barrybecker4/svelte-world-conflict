const SCALE_TIERS: { min: number; label: string }[] = [
    { min: 1e63, label: 'Vigintillion (10^63)' },
    { min: 1e60, label: 'Novemdecillion (10^60)' },
    { min: 1e57, label: 'Octodecillion (10^57)' },
    { min: 1e54, label: 'Septendecillion (10^54)' },
    { min: 1e51, label: 'Sexdecillion (10^51)' },
    { min: 1e48, label: 'Quindecillion (10^48)' },
    { min: 1e45, label: 'Quattuordecillion (10^45)' },
    { min: 1e42, label: 'Tredecillion (10^42)' },
    { min: 1e39, label: 'Duodecillion (10^39)' },
    { min: 1e36, label: 'Undecillion (10^36)' },
    { min: 1e33, label: 'Decillion (10^33)' },
    { min: 1e30, label: 'Nonillion (10^30)' },
    { min: 1e27, label: 'Octillion (10^27)' },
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

/** Tooltip for values shown with compact number/currency suffixes from 10^6 (M, B, T, Qa, Qi, …). */
export function getCompactNumberTooltip(value: number | null | undefined): string | undefined {
    if (value == null || !Number.isFinite(value)) return undefined;
    return scaleTooltipLabel(Math.abs(value), 1e6);
}

/** Tooltip for values shown with formatUSD-style suffixes from 10^3 (K, M, B, T, Qa, …). */
export function getUsdFiatScaleTooltip(amount: number | null | undefined): string | undefined {
    if (amount == null || !Number.isFinite(amount)) return undefined;
    return scaleTooltipLabel(Math.abs(amount), 1e3);
}

export type CurrencyScaleTooltipMode = 'compact' | 'usdFiat';

/** Picks tooltip to match full fiat (K+) vs compact-only / BTC-scale display. */
export function getCurrencyScaleTooltip(
    amount: number | null | undefined,
    mode: CurrencyScaleTooltipMode
): string | undefined {
    return mode === 'compact' ? getCompactNumberTooltip(amount) : getUsdFiatScaleTooltip(amount);
}
