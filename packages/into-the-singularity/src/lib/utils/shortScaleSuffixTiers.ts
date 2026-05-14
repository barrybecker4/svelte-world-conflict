/**
 * Short-scale (US) compact suffix tiers for divisors ≥ 10^6.
 * Descending `divisor` order; first match wins.
 * Sx = sextillion (10^21); higher tiers use distinct abbreviations (Sc = sexdecillion, etc.).
 */
export const SHORT_SCALE_SUFFIX_TIERS: readonly { divisor: number; suffix: string }[] = [
    { divisor: 1e63, suffix: 'Vg' },
    { divisor: 1e60, suffix: 'Nv' },
    { divisor: 1e57, suffix: 'Od' },
    { divisor: 1e54, suffix: 'St' },
    { divisor: 1e51, suffix: 'Sc' },
    { divisor: 1e48, suffix: 'Qn' },
    { divisor: 1e45, suffix: 'Qt' },
    { divisor: 1e42, suffix: 'Td' },
    { divisor: 1e39, suffix: 'Dd' },
    { divisor: 1e36, suffix: 'Ud' },
    { divisor: 1e33, suffix: 'De' },
    { divisor: 1e30, suffix: 'No' },
    { divisor: 1e27, suffix: 'O' },
    { divisor: 1e24, suffix: 'Sp' },
    { divisor: 1e21, suffix: 'Sx' },
    { divisor: 1e18, suffix: 'Qi' },
    { divisor: 1e15, suffix: 'Qa' },
    { divisor: 1e12, suffix: 'T' },
    { divisor: 1e9, suffix: 'B' },
    { divisor: 1e6, suffix: 'M' }
] as const;

function intlStandard(value: number, minimumFractionDigits: number, maximumFractionDigits: number): string {
    return new Intl.NumberFormat('en-US', {
        notation: 'standard',
        minimumFractionDigits,
        maximumFractionDigits
    }).format(value);
}

/**
 * Mantissa for compact M+ scales: commas / no decimals when ≥1000, else two decimals;
 * avoids scientific notation from `toPrecision`/`toFixed` edge cases at extreme magnitudes.
 */
export function formatShortScaleCoefficient(scaled: number): string {
    if (!Number.isFinite(scaled)) return String(scaled);
    if (scaled >= 1000) {
        let s = intlStandard(scaled, 0, 0);
        if (/[eE]/.test(s)) s = intlStandard(scaled, 0, 2);
        return s;
    }
    let fixed = scaled.toFixed(2);
    if (/[eE]/.test(fixed)) fixed = intlStandard(scaled, 2, 2);
    return fixed;
}
