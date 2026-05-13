/**
 * Compact positive-number display for Fermi UI (order-of-magnitude friendly).
 */

const SUFFIX_UNITS = ['', 'k', 'M', 'B', 'T', 'P'] as const;
const MAX_UNIT_INDEX = SUFFIX_UNITS.length - 1;

const SCALE_WORD: Record<number, string> = {
    1: 'thousand',
    2: 'million',
    3: 'billion',
    4: 'trillion',
    5: 'quadrillion (10^15; U.S. short scale, not SI peta)'
};

type LargeTier =
    | { kind: 'suffix'; mantissa: number; unitIndex: number }
    | { kind: 'scientific' };

function fermiLargeTier(value: number): LargeTier | null {
    if (!Number.isFinite(value) || value <= 0 || value < 1000) return null;
    let unitIndex = 0;
    let mantissa = value;
    while (mantissa >= 1000 && unitIndex < MAX_UNIT_INDEX) {
        mantissa /= 1000;
        unitIndex++;
    }
    if (unitIndex === MAX_UNIT_INDEX && mantissa >= 1000) {
        return { kind: 'scientific' };
    }
    return { kind: 'suffix', mantissa, unitIndex };
}

function scientificParts(value: number): { mantissaStr: string; exp: number } {
    let exp = Math.floor(Math.log10(value));
    let mantissa = value / 10 ** exp;
    mantissa = Number(mantissa.toPrecision(2));
    if (mantissa >= 10) {
        mantissa /= 10;
        exp += 1;
    }
    const mantissaStr = mantissa.toFixed(2).replace(/\.?0+$/, '');
    return { mantissaStr, exp };
}

/** Compact scientific style for very large magnitudes (matches {@link formatFermiNumber}). */
export function formatFermiScientific(value: number): string {
    const { mantissaStr, exp } = scientificParts(value);
    return `${mantissaStr}×10^${exp}`;
}

function shouldUseScientific(value: number, tier: LargeTier | null): boolean {
    if (value > Number.MAX_SAFE_INTEGER) return true;
    return tier?.kind === 'scientific';
}

/** Above this (exclusive), thumb tooltips use exponential form (3 significant figures). */
export const THUMB_TOOLTIP_EXP_UPPER = 1_000_000_000_000_000;
/** Below this (exclusive), thumb tooltips use exponential form (3 significant figures). */
export const THUMB_TOOLTIP_EXP_LOWER = 1e-13;

const THUMB_TOOLTIP_SIG_DIGITS = 3;

/** Rounds a positive finite number to {@link sigDigits} significant digits. */
export function roundToSignificantDigits(value: number, sigDigits: number): number {
    if (!Number.isFinite(value) || value === 0) return value;
    const exp = Math.floor(Math.log10(value));
    const power = sigDigits - 1 - exp;
    const magnitude = 10 ** power;
    return Math.round(value * magnitude) / magnitude;
}

/**
 * Tooltip for log-slider thumbs: comma grouping to {@link THUMB_TOOLTIP_SIG_DIGITS} significant
 * digits, or `toPrecision(3)` exponential when {@link THUMB_TOOLTIP_EXP_UPPER} or
 * {@link THUMB_TOOLTIP_EXP_LOWER} is crossed.
 */
export function formatThumbTooltipNumber(value: number): string {
    if (!Number.isFinite(value) || value <= 0) return '—';
    if (value > THUMB_TOOLTIP_EXP_UPPER || value < THUMB_TOOLTIP_EXP_LOWER) {
        return value.toPrecision(THUMB_TOOLTIP_SIG_DIGITS);
    }
    const r = roundToSignificantDigits(value, THUMB_TOOLTIP_SIG_DIGITS);
    const intish =
        r >= 1 &&
        (Number.isInteger(r) ||
            Math.abs(r - Math.round(r)) < 1e-12 * Math.max(1, Math.abs(r)));
    if (intish) {
        return Math.round(r).toLocaleString('en-US', { useGrouping: true });
    }
    return r.toLocaleString('en-US', {
        useGrouping: true,
        maximumFractionDigits: 20
    });
}

export function formatFermiNumber(value: number): string {
    if (!Number.isFinite(value) || value <= 0) return '—';
    if (value < 1e-6) return value.toExponential(1);
    if (value < 1000) {
        return value < 10 ? value.toPrecision(2) : Math.round(value).toLocaleString();
    }
    const tier = fermiLargeTier(value);
    if (shouldUseScientific(value, tier)) {
        return formatFermiScientific(value);
    }
    if (!tier || tier.kind !== 'suffix') return formatFermiScientific(value);
    const { mantissa, unitIndex } = tier;
    const d = mantissa >= 100 ? 0 : mantissa >= 10 ? 1 : 2;
    return `${mantissa.toFixed(d)}${SUFFIX_UNITS[unitIndex]}`;
}

/**
 * Long-form explanation for tooltips and accessibility (matches {@link formatFermiNumber} tiers).
 */
export function describeFermiNumber(value: number): string {
    if (!Number.isFinite(value) || value <= 0) {
        return 'Not a positive number.';
    }
    if (value < 1e-6) {
        return `Very small positive number: ${value.toExponential(1)} (shown in scientific notation).`;
    }
    if (value < 1000) {
        const compact = formatFermiNumber(value);
        if (value < 10) {
            return `About ${compact} on the readout (a value between 1 and 10).`;
        }
        return `About ${Math.round(value).toLocaleString('en-US')} (${compact} on the readout).`;
    }
    const tier = fermiLargeTier(value);
    if (shouldUseScientific(value, tier)) {
        const compact = formatFermiScientific(value);
        const { mantissaStr, exp } = scientificParts(value);
        if (mantissaStr === '1') {
            return (
                `Roughly ${compact}. In plain words: ten to the ${exp} — a 1 with ${exp} zeros after it ` +
                '(multiply ten by itself that many times).'
            );
        }
        return (
            `Roughly ${compact}. In plain words: about ${mantissaStr} times a 1 with ${exp} zeros after it ` +
            '(powers of ten).'
        );
    }
    if (!tier || tier.kind !== 'suffix') {
        return formatFermiNumber(value);
    }
    const { mantissa, unitIndex } = tier;
    const d = mantissa >= 100 ? 0 : mantissa >= 10 ? 1 : 2;
    const mantissaStr = mantissa.toFixed(d);
    const scale = SCALE_WORD[unitIndex] ?? 'large number';
    const full = Math.round(value).toLocaleString('en-US');
    return `About ${mantissaStr} ${scale} (${full}).`;
}
