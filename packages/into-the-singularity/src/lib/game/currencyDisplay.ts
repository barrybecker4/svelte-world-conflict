// Currency display system - dual currency (fiat/Bitcoin) formatting

import type { MacroState } from './types';

export type CurrencyMode = 'fiat' | 'bitcoin';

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
     * Format USD amount with appropriate unit
     */
    formatUSD(amount: number | null | undefined): string {
        if (amount == null || isNaN(amount)) {
            return '$0.00';
        }
        if (amount >= 1_000_000_000) {
            return `$${(amount / 1_000_000_000).toFixed(2)}B`;
        } else if (amount >= 1_000_000) {
            return `$${(amount / 1_000_000).toFixed(2)}M`;
        } else if (amount >= 1_000) {
            return `$${(amount / 1_000).toFixed(2)}K`;
        }
        return `$${amount.toFixed(2)}`;
    }

    /**
     * Format BTC amount with appropriate unit
     */
    formatBTC(btcAmount: number): string {
        if (btcAmount >= 1) {
            return `₿${btcAmount.toFixed(4)}`;
        } else if (btcAmount >= 0.01) {
            return `₿${btcAmount.toFixed(6)}`;
        } else {
            return `₿${btcAmount.toFixed(8)}`;
        }
    }

    /**
     * Get BTC price from macro state
     */
    getBtcPrice(macro: MacroState): number {
        return macro.assetPrices.bitcoin || 100_000;
    }
}
