import type { MacroState } from '$lib/game/types';
import { EXTERNAL_BTC_HOLDING_FRACTION } from '$lib/game/constants/gameConstants';
import {
    btcAmountExceedsDisplayCap,
    getBtcPerDollarForDisplay,
    getDisplayCapSupply,
    toNumeraireForDisplay,
    toNumeraireForDisplayCost
} from './currencyDisplay/numeraire';
import { formatBitcoinAmount, formatChartBitcoin, formatUSD } from './currencyDisplay/formatters';

export {
    btcAmountExceedsDisplayCap,
    getBtcPerDollarForDisplay,
    getDisplayCapSupply,
    toNumeraireForDisplay,
    toNumeraireForDisplayCost
};

/**
 * `allocableBtcPool`: cap at the slice of circulating supply companies compete for (see `EXTERNAL_BTC_HOLDING_FRACTION`).
 * Use for literal BTC balances (cash, portfolio BTC) where the game enforces that pool.
 * `none`: format any finite BTC amount — use for nominal wealth (net worth, valuation, debt, credit) denominated in BTC;
 * those can exceed the allocable pool because equity is mark-to-market, not a sum of physical coins.
 */
export type BitcoinAmountCapMode = 'allocableBtcPool' | 'none';

export function formatBitcoinAmountOrThrow(
    btc: number,
    macro: MacroState | null | undefined,
    label: string,
    capMode: BitcoinAmountCapMode = 'allocableBtcPool'
): string {
    if (!Number.isFinite(btc)) return `${label}: invalid (not a number)`;
    if (capMode === 'none') {
        return formatBitcoinAmount(btc);
    }
    const cap = getDisplayCapSupply(macro);
    if (btcAmountExceedsDisplayCap(btc, cap)) return `${label}: exceeds supply (max ${formatBitcoinAmount(cap)})`;
    return formatBitcoinAmount(btc);
}

export type CurrencyMode = 'fiat' | 'bitcoin';
const FALLBACK_BTC_PRICE = 100_000;
export { formatBitcoinAmount, formatChartBitcoin } from './currencyDisplay/formatters';

export class CurrencyDisplay {
    mode: CurrencyMode;

    constructor(mode: CurrencyMode = 'fiat') {
        this.mode = mode;
    }

    format(amount: number | null | undefined, btcPrice: number, macro?: MacroState | null): string {
        if (amount == null || isNaN(amount)) return macro?.monetaryStandard === 'bitcoin' ? '₿0' : '$0.00';
        if (macro?.monetaryStandard === 'bitcoin') {
            const cap = getDisplayCapSupply(macro);
            if (btcAmountExceedsDisplayCap(amount, cap)) return `exceeds supply (max ${formatBitcoinAmount(cap)})`;
            return this.formatBTC(amount);
        }
        if (this.mode === 'bitcoin') {
            const btcAmount = btcPrice > 0 ? amount / btcPrice : 0;
            const cap = getDisplayCapSupply(macro);
            if (btcAmountExceedsDisplayCap(btcAmount, cap)) return `exceeds supply (max ${formatBitcoinAmount(cap)})`;
            return this.formatBTC(btcAmount);
        }
        return this.formatUSD(amount);
    }

    formatDual(amount: number | null | undefined, btcPrice: number, macro?: MacroState | null): string {
        if (macro?.monetaryStandard === 'bitcoin') return this.format(amount, btcPrice, macro);
        const usd = this.formatUSD(amount ?? 0);
        const btcAmount = amount != null && !isNaN(amount) ? amount / btcPrice : 0;
        const cap = getDisplayCapSupply(macro);
        if (this.mode === 'bitcoin' && btcAmountExceedsDisplayCap(btcAmount, cap)) {
            return `${usd} (exceeds supply, max ${formatBitcoinAmount(cap)})`;
        }
        const btc = this.formatBTC(btcAmount);
        if (this.mode === 'fiat') return `${usd} (${btc})`;
        return `${btc} (${usd})`;
    }

    formatUSD(amount: number | null | undefined): string {
        return formatUSD(amount);
    }

    formatBTC(btcAmount: number): string {
        return formatBitcoinAmount(btcAmount);
    }

    getBtcPrice(macro: MacroState): number {
        const assetPrice = macro.assetPrices?.bitcoin ?? FALLBACK_BTC_PRICE;
        const supply = macro.btcCirculatingSupply;
        const globalGdp = macro.globalGdp;
        if (supply == null || supply <= 0 || globalGdp == null || globalGdp <= 0) return assetPrice;
        const displaySupply =
            macro.monetaryStandard === 'bitcoin' ? supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION) : supply;
        return Math.max(assetPrice, (globalGdp * 4) / displaySupply);
    }
}

export function getBtcDisplayPrice(macro: MacroState | null | undefined): number {
    if (!macro) return FALLBACK_BTC_PRICE;
    return new CurrencyDisplay('bitcoin').getBtcPrice(macro);
}
