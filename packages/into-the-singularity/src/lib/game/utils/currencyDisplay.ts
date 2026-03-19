import type { MacroState } from '$lib/game/types';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION
} from '$lib/game/constants/gameConstants';

export function getBtcPerDollarForDisplay(macro: MacroState | null | undefined): number {
    if (!macro || macro.monetaryStandard !== 'bitcoin') return 1;
    const atTransition = macro.btcPerDollarAtTransition ?? 0;
    if (atTransition > 0) return atTransition;
    const btcPrice = macro.assetPrices?.bitcoin;
    if (btcPrice != null && btcPrice > 0 && Number.isFinite(btcPrice)) return 1 / btcPrice;
    // Fallback when Bitcoin standard but no valid price; caller should ensure valid macro upstream.
    return 1;
}

export function toNumeraireForDisplay(amountDollars: number, macro: MacroState | null | undefined): number {
    if (!macro || macro.monetaryStandard !== 'bitcoin') return amountDollars;
    const btcPerDollar = getBtcPerDollarForDisplay(macro);
    return amountDollars * btcPerDollar;
}

export function toNumeraireForDisplayCost(
    amountDollars: number,
    macro: MacroState | null | undefined
): number {
    if (!macro || macro.monetaryStandard !== 'bitcoin') return amountDollars;
    const btcPerDollar = getBtcPerDollarForDisplay(macro);
    const deflation =
        Math.pow(1 - (macro.btcDeflationRate ?? 0), macro.yearsOnBtcStandard ?? 0);
    return amountDollars * btcPerDollar * deflation;
}

export function getDisplayCapSupply(macro: MacroState | null | undefined): number {
    const supply = macro?.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    if (supply == null || supply <= 0) return BTC_AVAILABLE_SUPPLY;
    if (macro?.monetaryStandard === 'bitcoin') {
        return supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    }
    return supply;
}

export function formatBitcoinAmountOrThrow(
    btc: number,
    macro: MacroState | null | undefined,
    label: string
): string {
    if (!Number.isFinite(btc)) return `${label}: invalid (not a number)`;
    if (btc < 0) return `${label}: invalid (negative)`;
    const cap = getDisplayCapSupply(macro);
    if (btc > cap) return `${label}: exceeds supply (max ${formatBitcoinAmount(cap)})`;
    return formatBitcoinAmount(btc);
}

export type CurrencyMode = 'fiat' | 'bitcoin';
const MAX_SIGNIFICANT_DIGITS = 5;
const FALLBACK_BTC_PRICE = 100_000;

function toMaxSignificantDigits(value: number): number {
    if (value === 0 || !Number.isFinite(value)) return value;
    const magnitude = Math.pow(10, Math.floor(Math.log10(Math.abs(value))) - MAX_SIGNIFICANT_DIGITS + 1);
    return Math.round(value / magnitude) * magnitude;
}

const COMMAS_REGEX = /\B(?=(\d{3})+(?!\d))/g;

function formatNumberWithCommas(value: number): string {
    const str = value.toPrecision(MAX_SIGNIFICANT_DIGITS);
    let intPart: string;
    let decPart: string | undefined;
    if (str.includes('e')) {
        const num = parseFloat(str);
        if (Math.abs(num) >= 1e6) {
            return Math.round(num).toString().replace(COMMAS_REGEX, ',');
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

const USD_TIERS: { threshold: number; divisor: number; suffix: string }[] = [
    { threshold: 1e18, divisor: 1e18, suffix: 'P' },
    { threshold: 1e15, divisor: 1e15, suffix: 'Q' },
    { threshold: 1e12, divisor: 1e12, suffix: 'T' },
    { threshold: 1_000_000_000, divisor: 1_000_000_000, suffix: 'B' },
    { threshold: 1_000_000, divisor: 1_000_000, suffix: 'M' },
    { threshold: 1_000, divisor: 1_000, suffix: 'K' }
];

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

const SATOSHI_PER_BTC = 100_000_000;
const SATOSHI_THRESHOLD_BTC = 0.001;
const SATS_SIGNIFICANT_DIGITS_THRESHOLD = 100;
const SATS_MIN_SIG_DIGITS = 4;
function formatSats(sats: number): string {
    if (sats < SATS_SIGNIFICANT_DIGITS_THRESHOLD) {
        const s = sats.toPrecision(SATS_MIN_SIG_DIGITS).replace(/0+$/, '').replace(/\.$/, '');
        return `${s} sat`;
    }
    const rounded = toMaxSignificantDigits(sats);
    const formatted = rounded >= 1000
        ? rounded.toLocaleString('en-US', { maximumFractionDigits: 0 })
        : String(Math.round(rounded));
    return `${formatted} sat`;
}
export function formatBitcoinAmount(btc: number | null | undefined): string {
    if (btc == null || isNaN(btc)) return '₿0';
    if (btc > 0 && btc < SATOSHI_THRESHOLD_BTC) return formatSats(btc * SATOSHI_PER_BTC);
    return '₿' + formatNumberWithCommas(toMaxSignificantDigits(btc));
}

/** Format BTC for chart y-axis and tooltips: commas for >= 1000, M/B/T/Q for very large. */
export function formatChartBitcoin(btc: number | null | undefined): string {
    if (btc == null || isNaN(btc)) return '₿0';
    if (btc > 0 && btc < SATOSHI_THRESHOLD_BTC) return formatSats(btc * SATOSHI_PER_BTC);
    const v = btc;
    if (v >= 1e18) {
        const p = v / 1e18;
        const s = p >= 1000 ? p.toLocaleString(undefined, { maximumFractionDigits: 0 }) : p.toFixed(2);
        return `₿${s}P`;
    }
    if (v >= 1e15) {
        const q = v / 1e15;
        const s = q >= 1000 ? q.toLocaleString(undefined, { maximumFractionDigits: 0 }) : q.toFixed(2);
        return `₿${s}Q`;
    }
    if (v >= 1e12) {
        const t = v / 1e12;
        const s = t >= 1000 ? t.toLocaleString(undefined, { maximumFractionDigits: 0 }) : t.toFixed(2);
        return `₿${s}T`;
    }
    if (v >= 1e9) {
        const b = v / 1e9;
        const s = b >= 1000 ? b.toLocaleString(undefined, { maximumFractionDigits: 0 }) : b.toFixed(2);
        return `₿${s}B`;
    }
    if (v >= 1e6) {
        const m = v / 1e6;
        const s = m >= 1000 ? m.toLocaleString(undefined, { maximumFractionDigits: 0 }) : m.toFixed(2);
        return `₿${s}M`;
    }
    if (v >= 1000) {
        return `₿${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (v > 0 && v < 1) {
        return `₿${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
    }
    return `₿${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export class CurrencyDisplay {
    mode: CurrencyMode;

    constructor(mode: CurrencyMode = 'fiat') {
        this.mode = mode;
    }

    format(amount: number | null | undefined, btcPrice: number, macro?: MacroState | null): string {
        if (amount == null || isNaN(amount)) return macro?.monetaryStandard === 'bitcoin' ? '₿0' : '$0.00';
        if (macro?.monetaryStandard === 'bitcoin') {
            const cap = getDisplayCapSupply(macro);
            if (amount > cap) return `exceeds supply (max ${formatBitcoinAmount(cap)})`;
            return this.formatBTC(amount);
        }
        if (this.mode === 'bitcoin') {
            const btcAmount = btcPrice > 0 ? amount / btcPrice : 0;
            const cap = getDisplayCapSupply(macro);
            if (btcAmount > cap) return `exceeds supply (max ${formatBitcoinAmount(cap)})`;
            return this.formatBTC(btcAmount);
        }
        return this.formatUSD(amount);
    }

    formatDual(amount: number | null | undefined, btcPrice: number, macro?: MacroState | null): string {
        if (macro?.monetaryStandard === 'bitcoin') return this.format(amount, btcPrice, macro);
        const usd = this.formatUSD(amount ?? 0);
        const btcAmount = amount != null && !isNaN(amount) ? amount / btcPrice : 0;
        const cap = getDisplayCapSupply(macro);
        if (this.mode === 'bitcoin' && btcAmount > cap) {
            return `${usd} (exceeds supply, max ${formatBitcoinAmount(cap)})`;
        }
        const btc = this.formatBTC(btcAmount);
        if (this.mode === 'fiat') return `${usd} (${btc})`;
        return `${btc} (${usd})`;
    }

    formatUSD(amount: number | null | undefined): string {
        if (amount == null || isNaN(amount)) return '$0.00';
        const rounded = toMaxSignificantDigits(amount);
        const scaled = formatScaledUSD(rounded);
        if (scaled !== null) return scaled;
        if (rounded < 0) return `-$${addCommasToFixed(Math.abs(rounded))}`;
        return `$${addCommasToFixed(rounded)}`;
    }

    formatBTC(btcAmount: number): string {
        return formatBitcoinAmount(btcAmount);
    }

    getBtcPrice(macro: MacroState): number {
        const assetPrice = macro.assetPrices?.bitcoin ?? FALLBACK_BTC_PRICE;
        const supply = macro.btcCirculatingSupply;
        const globalGdp = macro.globalGdp;
        if (supply == null || supply <= 0 || globalGdp == null || globalGdp <= 0) return assetPrice;
        const displaySupply = macro.monetaryStandard === 'bitcoin'
            ? supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION) : supply;
        return Math.max(assetPrice, (globalGdp * 4) / displaySupply);
    }
}

export function getBtcDisplayPrice(macro: MacroState | null | undefined): number {
    if (!macro) return FALLBACK_BTC_PRICE;
    return new CurrencyDisplay('bitcoin').getBtcPrice(macro);
}
