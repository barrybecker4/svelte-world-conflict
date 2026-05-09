const MAX_SIGNIFICANT_DIGITS = 5;
const COMMAS_REGEX = /\B(?=(\d{3})+(?!\d))/g;
const SATOSHI_PER_BTC = 100_000_000;
const SATOSHI_THRESHOLD_BTC = 0.001;
const SATS_SIGNIFICANT_DIGITS_THRESHOLD = 100;
const SATS_MIN_SIG_DIGITS = 4;

const USD_TIERS: { threshold: number; divisor: number; suffix: string }[] = [
    { threshold: 1e24, divisor: 1e24, suffix: 'Sp' },
    { threshold: 1e21, divisor: 1e21, suffix: 'Sx' },
    { threshold: 1e18, divisor: 1e18, suffix: 'Qi' },
    { threshold: 1e15, divisor: 1e15, suffix: 'Qa' },
    { threshold: 1e12, divisor: 1e12, suffix: 'T' },
    { threshold: 1_000_000_000, divisor: 1_000_000_000, suffix: 'B' },
    { threshold: 1_000_000, divisor: 1_000_000, suffix: 'M' },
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
    const absRounded = Math.abs(rounded);
    const negative = rounded < 0;
    for (const { threshold, divisor, suffix } of USD_TIERS) {
        if (absRounded >= threshold) {
            const scaled = absRounded / divisor;
            const s = scaled >= 1000 ? formatNumberWithCommas(scaled) : scaled.toFixed(2);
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

function formatSats(sats: number): string {
    if (sats < SATS_SIGNIFICANT_DIGITS_THRESHOLD) {
        const abs = Math.abs(sats);
        if (abs > 0 && abs < 0.01) {
            const decimals = Math.min(14, Math.max(SATS_MIN_SIG_DIGITS, Math.ceil(-Math.log10(abs)) + 2));
            const s = sats.toFixed(decimals).replace(/\.?0+$/, '');
            return `${s} sat`;
        }
        const s = sats.toPrecision(SATS_MIN_SIG_DIGITS).replace(/0+$/, '').replace(/\.$/, '');
        return `${s} sat`;
    }
    const rounded = toMaxSignificantDigits(sats);
    const formatted =
        rounded >= 1000 ? rounded.toLocaleString('en-US', { maximumFractionDigits: 0 }) : String(Math.round(rounded));
    return `${formatted} sat`;
}

export function formatBitcoinAmount(btc: number | null | undefined): string {
    if (btc == null || isNaN(btc)) return '₿0';
    if (btc > 0 && btc < SATOSHI_THRESHOLD_BTC) return formatSats(btc * SATOSHI_PER_BTC);
    return '₿' + formatNumberWithCommas(toMaxSignificantDigits(btc));
}

export function formatUSD(amount: number | null | undefined): string {
    if (amount == null || isNaN(amount)) return '$0.00';
    const rounded = toMaxSignificantDigits(amount);
    const scaled = formatScaledUSD(rounded);
    if (scaled !== null) return scaled;
    if (rounded < 0) return `-$${addCommasToFixed(Math.abs(rounded))}`;
    return `$${addCommasToFixed(rounded)}`;
}

export function formatChartBitcoin(btc: number | null | undefined): string {
    if (btc == null || isNaN(btc)) return '₿0';
    if (btc > 0 && btc < SATOSHI_THRESHOLD_BTC) return formatSats(btc * SATOSHI_PER_BTC);
    const value = btc;
    if (value >= 1e24) return `₿${(value / 1e24).toFixed(2)}Sp`;
    if (value >= 1e21) return `₿${(value / 1e21).toFixed(2)}Sx`;
    if (value >= 1e18) return `₿${(value / 1e18).toFixed(2)}Qi`;
    if (value >= 1e15) return `₿${(value / 1e15).toFixed(2)}Qa`;
    if (value >= 1e12) return `₿${(value / 1e12).toFixed(2)}T`;
    if (value >= 1e9) return `₿${(value / 1e9).toFixed(2)}B`;
    if (value >= 1e6) return `₿${(value / 1e6).toFixed(2)}M`;
    if (value >= 1000) {
        return `₿${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (value > 0 && value < 1) {
        return `₿${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
    }
    return `₿${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
