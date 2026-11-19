import { SATOSHI_SUB_UNIT_TIERS } from 'shared-ui/utils/satoshiUnitTooltip';
import { formatShortScaleCoefficient, SHORT_SCALE_SUFFIX_TIERS } from '#lib/utils/shortScaleSuffixTiers.js';

const MAX_SIGNIFICANT_DIGITS = 5;
const COMMAS_REGEX = /\B(?=(\d{3})+(?!\d))/g;
const SATOSHI_PER_BTC = 100_000_000;
const SATOSHI_THRESHOLD_BTC = 0.001;
const SATS_SIGNIFICANT_DIGITS_THRESHOLD = 100;
const SATS_MIN_SIG_DIGITS = 4;

const USD_TIERS: { threshold: number; divisor: number; suffix: string }[] = [
    ...SHORT_SCALE_SUFFIX_TIERS.map(({ divisor, suffix }) => ({ threshold: divisor, divisor, suffix })),
    { threshold: 1_000, divisor: 1_000, suffix: 'K' }
];

export function toMaxSignificantDigits(value: number): number {
    if (value === 0 || !Number.isFinite(value)) return value;
    const magnitude = Math.pow(10, Math.floor(Math.log10(Math.abs(value))) - MAX_SIGNIFICANT_DIGITS + 1);
    return Math.round(value / magnitude) * magnitude;
}

export function formatNumberWithCommas(value: number): string {
    const str = value.toPrecision(MAX_SIGNIFICANT_DIGITS);
    let intPart: string;
    let decPart: string | undefined;
    if (str.includes('e')) {
        const num = parseFloat(str);
        if (!Number.isFinite(num)) return str;
        const abs = Math.abs(num);
        if (abs >= 1e6) {
            if (abs > Number.MAX_SAFE_INTEGER) {
                return num.toExponential(Math.max(2, MAX_SIGNIFICANT_DIGITS - 2));
            }
            const rounded = Math.round(num);
            const asInt = rounded.toString();
            if (/[eE]/.test(asInt)) {
                return num.toExponential(Math.max(2, MAX_SIGNIFICANT_DIGITS - 2));
            }
            return asInt.replace(COMMAS_REGEX, ',');
        }
        const fixed = num.toFixed(12).replace(/0+$/, '');
        [intPart, decPart] = fixed.split('.');
    } else {
        [intPart, decPart] = str.split('.');
    }
    const withCommas = intPart.replace(COMMAS_REGEX, ',');
    if (decPart === undefined) return withCommas;
    const trimmed = decPart.replace(/0+$/, '');
    return trimmed ? `${withCommas}.${trimmed}` : withCommas;
}

function formatScaledUSD(rounded: number): string | null {
    if (!Number.isFinite(rounded)) return null;
    const absRounded = Math.abs(rounded);
    const negative = rounded < 0;
    for (const { threshold, divisor, suffix } of USD_TIERS) {
        if (absRounded >= threshold) {
            const scaled = absRounded / divisor;
            if (!Number.isFinite(scaled)) return null;
            const s = formatShortScaleCoefficient(scaled);
            const prefix = negative ? '-$' : '$';
            return `${prefix}${s}${suffix}`;
        }
    }
    return null;
}

function addCommasToFixed(value: number): string {
    const [intPart, decPart] = value.toFixed(2).split('.');
    const withCommas = intPart.replace(COMMAS_REGEX, ',');
    return decPart !== undefined ? `${withCommas}.${decPart}` : withCommas;
}

const SUB_SAT_COMPACT_BELOW = 0.01;

function coefficientNumber(text: string): number {
    return Number(text.replace(/,/g, ''));
}

/**
 * Below 0.01 sat, pick the 1000× tier whose coefficient is in [1, 1000)
 * and print it like a short dollar coefficient. The floor tier is 10^-63.
 */
function formatCompactSubSats(absSats: number): string {
    const tiers = SATOSHI_SUB_UNIT_TIERS;
    let index = tiers.length - 1;
    for (let i = 0; i < tiers.length; i++) {
        if (absSats / 10 ** tiers[i].exponent >= 1 - 1e-8) {
            index = i;
            break;
        }
    }
    while (index > 0) {
        const text = formatShortScaleCoefficient(absSats / 10 ** tiers[index].exponent);
        if (coefficientNumber(text) < 1000) return `${text} ${tiers[index].suffix}`;
        index -= 1;
    }
    const text = formatShortScaleCoefficient(absSats / 10 ** tiers[0].exponent);
    return `${text} ${tiers[0].suffix}`;
}

/** Sub-satoshi and small fractional sat counts avoid collapsing to 0 sat from toPrecision truncation. */
function formatFractionalOrSmallSats(absSats: number): string {
    if (absSats < SUB_SAT_COMPACT_BELOW) return formatCompactSubSats(absSats);
    const decimals = Math.min(21, Math.max(SATS_MIN_SIG_DIGITS, Math.ceil(-Math.log10(absSats)) + 2));
    let s = absSats.toFixed(decimals).replace(/\.?0+$/, '');
    if (s !== '0') return `${s} sat`;
    const btc = absSats / SATOSHI_PER_BTC;
    const d = Math.min(28, Math.max(10, Math.ceil(-Math.log10(btc)) + 2));
    return `₿${btc.toFixed(d).replace(/\.?0+$/, '')}`;
}

function formatSats(sats: number): string {
    if (!Number.isFinite(sats) || sats === 0) return '0 sat';
    const abs = Math.abs(sats);
    if (abs < 1) {
        const formatted = formatFractionalOrSmallSats(abs);
        return sats < 0 ? `-${formatted}` : formatted;
    }
    if (abs < SATS_SIGNIFICANT_DIGITS_THRESHOLD) {
        if (abs > 0 && abs < 0.01) {
            const decimals = Math.min(14, Math.max(SATS_MIN_SIG_DIGITS, Math.ceil(-Math.log10(abs)) + 2));
            const sfrac = sats.toFixed(decimals).replace(/\.?0+$/, '');
            return `${sfrac} sat`;
        }
        const sPrec = sats.toPrecision(SATS_MIN_SIG_DIGITS).replace(/0+$/, '').replace(/\.$/, '');
        if (!/[eE]/.test(sPrec)) return `${sPrec} sat`;
        return formatFractionalOrSmallSats(abs);
    }
    const rounded = toMaxSignificantDigits(sats);
    const formatted =
        rounded >= 1000 ? rounded.toLocaleString('en-US', { maximumFractionDigits: 0 }) : String(Math.round(rounded));
    return `${formatted} sat`;
}

export function formatBitcoinAmount(btc: number | null | undefined): string {
    if (btc == null || isNaN(btc)) return '₿0';
    if (btc !== 0 && Math.abs(btc) < SATOSHI_THRESHOLD_BTC) return formatSats(btc * SATOSHI_PER_BTC);
    const abs = Math.abs(btc);
    if (abs >= 1_000_000) {
        return formatChartBitcoin(btc);
    }
    return '₿' + formatNumberWithCommas(toMaxSignificantDigits(btc));
}

export function formatUSD(amount: number | null | undefined): string {
    if (amount == null || !Number.isFinite(amount)) return '$0.00';
    const rounded = toMaxSignificantDigits(amount);
    if (!Number.isFinite(rounded)) return '$0.00';
    const scaled = formatScaledUSD(rounded);
    if (scaled !== null) return scaled;
    if (rounded < 0) return `-$${addCommasToFixed(Math.abs(rounded))}`;
    return `$${addCommasToFixed(rounded)}`;
}

export function formatChartBitcoin(btc: number | null | undefined): string {
    if (btc == null || isNaN(btc)) return '₿0';
    if (btc !== 0 && Math.abs(btc) < SATOSHI_THRESHOLD_BTC) return formatSats(btc * SATOSHI_PER_BTC);
    const value = btc;
    for (const { divisor, suffix } of SHORT_SCALE_SUFFIX_TIERS) {
        if (value >= divisor) {
            const scaled = value / divisor;
            return `₿${formatShortScaleCoefficient(scaled)}${suffix}`;
        }
    }
    if (value >= 1000) {
        return `₿${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (value > 0 && value < 1) {
        return `₿${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
    }
    return `₿${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
