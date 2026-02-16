// Currency display system - dual currency (fiat/Bitcoin) formatting

import type { MacroState } from './types';

export type CurrencyMode = 'fiat' | 'bitcoin';

const MAX_SIGNIFICANT_DIGITS = 5;

function toMaxSignificantDigits(value: number): number {
    if (value === 0 || !Number.isFinite(value)) return value;
    const magnitude = Math.pow(
        10,
        Math.floor(Math.log10(Math.abs(value))) - MAX_SIGNIFICANT_DIGITS + 1
    );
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
        const fixed = num.toFixed(12).replace(/0+$/, '');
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

/**
 * Format a raw BTC amount for display: at most 5 significant digits,
 * with thousands/millions comma delimiters when the amount is large.
 */
export function formatBitcoinAmount(btc: number | null | undefined): string {
    if (btc == null || isNaN(btc)) return '₿0';
    const rounded = toMaxSignificantDigits(btc);
    return '₿' + formatNumberWithCommas(rounded);
}

export class CurrencyDisplay {
    mode: CurrencyMode;

    constructor(mode: CurrencyMode = 'fiat') {
        this.mode = mode;
    }

    /**
     * Format amount in selected currency
     */
    format(amountInFiat: number | null | undefined, btcPrice: number): string {
        if (amountInFiat == null || isNaN(amountInFiat)) {
            return '$0.00';
        }
        if (this.mode === 'fiat') {
            return this.formatUSD(amountInFiat);
        } else {
            const btcAmount = amountInFiat / btcPrice;
            return this.formatBTC(btcAmount);
        }
    }

    /**
     * Format with both currencies shown
     */
    formatDual(amountInFiat: number | null | undefined, btcPrice: number): string {
        const usd = this.formatUSD(amountInFiat);
        const btcAmount = amountInFiat != null && !isNaN(amountInFiat) ? amountInFiat / btcPrice : 0;
        const btc = this.formatBTC(btcAmount);

        if (this.mode === 'fiat') {
            return `${usd} (${btc})`;
        } else {
            return `${btc} (${usd})`;
        }
    }

    /**
     * Format USD amount with appropriate unit (at most 5 significant digits).
     * Uses K, M, B, T, Q suffixes with 2 decimals when scaled value in [1, 1000).
     */
    formatUSD(amount: number | null | undefined): string {
        if (amount == null || isNaN(amount)) {
            return '$0.00';
        }
        const rounded = toMaxSignificantDigits(amount);
        const qQ = rounded / 1e15;
        const qT = rounded / 1e12;
        const qB = rounded / 1_000_000_000;
        const qM = rounded / 1_000_000;
        const qK = rounded / 1_000;
        if (rounded >= 1e15) {
            const s = qQ >= 1000 ? formatNumberWithCommas(qQ) : qQ.toFixed(2);
            return `$${s}Q`;
        }
        if (rounded >= 1e12) {
            const s = qT >= 1000 ? formatNumberWithCommas(qT) : qT.toFixed(2);
            return `$${s}T`;
        }
        if (rounded >= 1_000_000_000) {
            const s = qB >= 1000 ? formatNumberWithCommas(qB) : qB.toFixed(2);
            return `$${s}B`;
        }
        if (rounded >= 1_000_000) {
            const s = qM >= 1000 ? formatNumberWithCommas(qM) : qM.toFixed(2);
            return `$${s}M`;
        }
        if (rounded >= 1_000) {
            const s = qK >= 1000 ? formatNumberWithCommas(qK) : qK.toFixed(2);
            return `$${s}K`;
        }
        const str = rounded.toPrecision(MAX_SIGNIFICANT_DIGITS);
        const fixed = str.includes('e') ? rounded.toFixed(2) : parseFloat(str).toFixed(2);
        return `$${fixed}`;
    }

    /**
     * Format BTC amount: at most 5 significant digits, with comma delimiters when large.
     */
    formatBTC(btcAmount: number): string {
        return formatBitcoinAmount(btcAmount);
    }

    /**
     * Get BTC price from macro state
     */
    getBtcPrice(macro: MacroState): number {
        return macro.assetPrices.bitcoin || 100_000;
    }
}
