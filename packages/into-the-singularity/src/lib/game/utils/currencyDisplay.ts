// Currency display system - dual currency (fiat/Bitcoin) formatting

import type { MacroState } from '$lib/game/types';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION
} from '$lib/game/constants/gameConstants';

/** Convert dollar amount to BTC when under Bitcoin standard. Returns amount unchanged when fiat. */
export function toNumeraireForDisplay(amountDollars: number, macro: MacroState | null | undefined): number {
    if (!macro || macro.monetaryStandard !== 'bitcoin') return amountDollars;
    const btcPerDollar =
        (macro.btcPerDollarAtTransition ?? 0) > 0
            ? macro.btcPerDollarAtTransition!
            : macro.assetPrices?.bitcoin && macro.assetPrices.bitcoin > 0
              ? 1 / macro.assetPrices.bitcoin
              : 1;
    return amountDollars * btcPerDollar;
}

/**
 * Convert dollar cost to display numeraire. Under Bitcoin standard applies btcPerDollar and deflation
 * (matches WorkforceProcessor logic). Use for displaying config costs (e.g. getAIAnnualCost).
 */
export function toNumeraireForDisplayCost(
    amountDollars: number,
    macro: MacroState | null | undefined
): number {
    if (!macro || macro.monetaryStandard !== 'bitcoin') return amountDollars;
    const btcPerDollar =
        (macro.btcPerDollarAtTransition ?? 0) > 0
            ? macro.btcPerDollarAtTransition!
            : macro.assetPrices?.bitcoin && macro.assetPrices.bitcoin > 0
              ? 1 / macro.assetPrices.bitcoin
              : 1;
    const deflation =
        Math.pow(1 - (macro.btcDeflationRate ?? 0), macro.yearsOnBtcStandard ?? 0);
    return amountDollars * btcPerDollar * deflation;
}

/** Max BTC to show when displaying in BTC. Under bitcoin standard uses allocable supply; otherwise circulating. */
export function getDisplayCapSupply(macro: MacroState | null | undefined): number {
    const supply = macro?.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    if (supply == null || supply <= 0) return BTC_AVAILABLE_SUPPLY;
    if (macro?.monetaryStandard === 'bitcoin') {
        return supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    }
    return supply;
}

/**
 * Format a BTC amount for display. If amount exceeds allocable supply or is invalid (e.g. legacy
 * data in wrong units), returns a short diagnostic so the UI does not crash and the user can see
 * what is wrong; use when displaying company cash, net worth, debt, or credit under Bitcoin standard.
 */
export function formatBitcoinAmountOrThrow(
    btc: number,
    macro: MacroState | null | undefined,
    label: string
): string {
    if (!Number.isFinite(btc)) {
        return `${label}: invalid (not a number)`;
    }
    if (btc < 0) {
        return `${label}: invalid (negative)`;
    }
    const cap = getDisplayCapSupply(macro);
    if (btc > cap) {
        const capFormatted = formatBitcoinAmount(cap);
        return `${label}: exceeds supply (max ${capFormatted})`;
    }
    return formatBitcoinAmount(btc);
}

export type CurrencyMode = 'fiat' | 'bitcoin';

const MAX_SIGNIFICANT_DIGITS = 5;
/** Display fallback when macro.assetPrices.bitcoin is missing or zero; masks invalid data. Prefer ensuring valid macro upstream. */
const FALLBACK_BTC_PRICE = 100_000;

function toMaxSignificantDigits(value: number): number {
    if (value === 0 || !Number.isFinite(value)) return value;
    const magnitude = Math.pow(10, Math.floor(Math.log10(Math.abs(value))) - MAX_SIGNIFICANT_DIGITS + 1);
    return Math.round(value / magnitude) * magnitude;
}

/**
 * Format a number for display without ever using exponential notation.
 * Used for Bitcoin amounts (0 to 21M); avoids 1e-5 style output.
 */
function formatNumberWithCommas(value: number): string {
    const str = value.toPrecision(MAX_SIGNIFICANT_DIGITS);
    if (str.includes('e')) {
        const num = parseFloat(str);
        if (Math.abs(num) >= 1e6) {
            const intStr = Math.round(num).toString();
            return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        }
        const fixedStr = num.toFixed(12);
        const fixed = fixedStr.replace(/0+$/, '');
        const [intPart, decPart] = fixed.split('.');
        const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        return decPart !== undefined && decPart !== '' ? `${withCommas}.${decPart}` : withCommas;
    }
    const [intPart, decPart] = str.split('.');
    const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (decPart === undefined) return withCommas;
    const trimmedDec = decPart.replace(/0+$/, '');
    return trimmedDec ? `${withCommas}.${trimmedDec}` : withCommas;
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

/** Add thousands separators to a number formatted with toFixed(2). */
function addCommasToFixed(value: number): string {
    const fixed = value.toFixed(2);
    const [intPart, decPart] = fixed.split('.');
    const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return decPart !== undefined ? `${withCommas}.${decPart}` : withCommas;
}

const SATOSHI_PER_BTC = 100_000_000;
const SATOSHI_THRESHOLD_BTC = 0.001;
const SATS_SIGNIFICANT_DIGITS_THRESHOLD = 100;
const SATS_MIN_SIG_DIGITS = 4;

/**
 * Format a raw BTC amount for display: at most 5 significant digits,
 * with thousands/millions comma delimiters when the amount is large.
 * For amounts less than 0.001 BTC, displays in satoshis (e.g. "2.134 sat", "1,234 sat").
 * Values under 100 sats use significant-digit formatting to avoid rounding to "0 sat".
 */
export function formatBitcoinAmount(btc: number | null | undefined): string {
    if (btc == null || isNaN(btc)) return '₿0';
    if (btc < SATOSHI_THRESHOLD_BTC && btc > 0) {
        const sats = btc * SATOSHI_PER_BTC;
        let formatted: string;
        if (sats < SATS_SIGNIFICANT_DIGITS_THRESHOLD) {
            const precisionStr = sats.toPrecision(SATS_MIN_SIG_DIGITS);
            const noTrailingZeros = precisionStr.replace(/0+$/, '');
            formatted = noTrailingZeros.replace(/\.$/, '');
        } else {
            const rounded = toMaxSignificantDigits(sats);
            formatted =
                rounded >= 1000
                    ? rounded.toLocaleString('en-US', { maximumFractionDigits: 0 })
                    : String(Math.round(rounded));
        }
        return `${formatted} sat`;
    }
    const rounded = toMaxSignificantDigits(btc);
    return '₿' + formatNumberWithCommas(rounded);
}

export class CurrencyDisplay {
    mode: CurrencyMode;

    constructor(mode: CurrencyMode = 'fiat') {
        this.mode = mode;
    }

    /**
     * Format amount in selected currency.
     * When macro.monetaryStandard === 'bitcoin', amount is already in BTC (no division).
     * Otherwise amount is in fiat; divide by btcPrice when displaying in bitcoin mode.
     */
    format(amount: number | null | undefined, btcPrice: number, macro?: MacroState | null): string {
        if (amount == null || isNaN(amount)) {
            return macro?.monetaryStandard === 'bitcoin' ? '₿0' : '$0.00';
        }
        if (macro?.monetaryStandard === 'bitcoin') {
            const cap = getDisplayCapSupply(macro);
            if (amount > cap) {
                throw new Error(
                    `Logic error: amount (${amount} BTC) exceeds allocable Bitcoin supply (${cap}). ` +
                        'Fix the conversion or flow that produced this value.'
                );
            }
            return this.formatBTC(amount);
        }
        if (this.mode === 'bitcoin') {
            const btcAmount = btcPrice > 0 ? amount / btcPrice : 0;
            const cap = getDisplayCapSupply(macro);
            if (btcAmount > cap) {
                throw new Error(
                    `Logic error: amount (${btcAmount} BTC) exceeds allocable Bitcoin supply (${cap}). ` +
                        'Fix the conversion or flow that produced this value.'
                );
            }
            return this.formatBTC(btcAmount);
        }
        return this.formatUSD(amount);
    }

    /**
     * Format with both currencies shown.
     * When macro.monetaryStandard === 'bitcoin', amount is already BTC; returns BTC-only.
     */
    formatDual(amount: number | null | undefined, btcPrice: number, macro?: MacroState | null): string {
        if (macro?.monetaryStandard === 'bitcoin') {
            return this.format(amount, btcPrice, macro);
        }
        const usd = this.formatUSD(amount ?? 0);
        const btcAmount = amount != null && !isNaN(amount) ? amount / btcPrice : 0;
        if (this.mode === 'bitcoin') {
            const cap = getDisplayCapSupply(macro);
            if (btcAmount > cap) {
                throw new Error(
                    `Logic error: amount (${btcAmount} BTC) exceeds allocable Bitcoin supply (${cap}). ` +
                        'Fix the conversion or flow that produced this value.'
                );
            }
        }
        const btc = this.formatBTC(btcAmount);

        if (this.mode === 'fiat') return `${usd} (${btc})`;
        return `${btc} (${usd})`;
    }

    /**
     * Format USD amount with appropriate unit (at most 5 significant digits).
     * Uses K, M, B, T, Q, P suffixes with 2 decimals when scaled value in [1, 1000).
     */
    formatUSD(amount: number | null | undefined): string {
        if (amount == null || isNaN(amount)) {
            return '$0.00';
        }
        const rounded = toMaxSignificantDigits(amount);
        const scaled = formatScaledUSD(rounded);
        if (scaled !== null) return scaled;
        if (rounded < 0) return `-$${addCommasToFixed(Math.abs(rounded))}`;
        return `$${addCommasToFixed(rounded)}`;
    }

    /**
     * Format BTC amount: at most 5 significant digits, with comma delimiters when large.
     */
    formatBTC(btcAmount: number): string {
        return formatBitcoinAmount(btcAmount);
    }

    /**
     * Get supply-consistent BTC price for display (global wealth / supply, floored by market price).
     * Under bitcoin standard uses allocable supply so displayed amounts stay within game-available BTC.
     * When globalGdp or btcCirculatingSupply are missing/zero, returns asset price only.
     */
    getBtcPrice(macro: MacroState): number {
        const assetPrice = macro.assetPrices?.bitcoin ?? FALLBACK_BTC_PRICE;
        const globalGdp = macro.globalGdp;
        const supply = macro.btcCirculatingSupply;
        if (supply == null || supply <= 0 || globalGdp == null || globalGdp <= 0) return assetPrice;
        const globalWealth = globalGdp * 4;
        const displaySupply =
            macro.monetaryStandard === 'bitcoin'
                ? supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION)
                : supply;
        const supplyConsistentPrice = globalWealth / displaySupply;
        return Math.max(assetPrice, supplyConsistentPrice);
    }
}

/**
 * Get the BTC price used for converting numeraire to BTC display.
 * Use this when showing "liquid Bitcoin" under Bitcoin standard so the same conversion
 * as net worth is used (avoids portfolio showing 2M BTC while net worth shows 1k BTC).
 */
export function getBtcDisplayPrice(macro: MacroState | null | undefined): number {
    if (!macro) return FALLBACK_BTC_PRICE;
    return new CurrencyDisplay('bitcoin').getBtcPrice(macro);
}
