import { CurrencyDisplay } from '$lib/game/utils/currencyDisplay';
import type { MacroState } from '$lib/game/types';
import type { CurrencyMode } from '$lib/game/utils/currencyDisplay';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION
} from '$lib/game/constants/gameConstants';
import { formatBitcoinAmount } from '$lib/game/utils/currencyDisplay';
import { formatCompactCurrency, formatCompactNumber } from '$lib/utils/compactNumberFormatting';

function getBtcDisplayCap(macro: MacroState): number {
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    if (macro.monetaryStandard === 'bitcoin') {
        return supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    }
    return supply;
}

/**
 * Format share price with higher precision for sub-dollar amounts.
 * Uses 4 decimals for values under $0.01 to make penny stocks visible.
 * When macro.monetaryStandard === 'bitcoin', always formats as BTC.
 */
export function formatSharePrice(
    amount: number | null | undefined,
    macro: MacroState | null,
    mode: CurrencyMode
): string {
    if (amount == null || isNaN(amount)) {
        return macro?.monetaryStandard === 'bitcoin' ? '₿0' : '$0.00';
    }
    if (macro?.monetaryStandard === 'bitcoin') {
        return formatBitcoinAmount(amount);
    }
    if (amount >= 1) {
        return formatCurrency(amount, macro, mode);
    }
    if (amount < 0.01 && amount > 0) {
        return `$${amount.toFixed(4)}`;
    }
    return formatCurrency(amount, macro, mode);
}

/**
 * Format very large amounts (e.g. global GDP) in compact form: $4.88B, $100.50T, $1.25Q.
 * When macro.monetaryStandard === 'bitcoin' or mode is 'bitcoin', displays in BTC (e.g. ₿1.25B).
 */
export function formatLargeCurrency(
    amount: number | null | undefined,
    macro?: MacroState | null,
    mode?: CurrencyMode
): string {
    if (amount == null || isNaN(amount) || amount < 0) {
        return macro?.monetaryStandard === 'bitcoin' || mode === 'bitcoin' ? '₿0' : '$0';
    }
    const useBtc = macro?.monetaryStandard === 'bitcoin' || (macro != null && mode === 'bitcoin');
    if (useBtc && macro != null) {
        const currencyDisplay = new CurrencyDisplay('bitcoin');
        const btcPrice = currencyDisplay.getBtcPrice(macro);
        if (btcPrice <= 0) return '₿0';
        const btcAmount = amount / btcPrice;
        const cap = getBtcDisplayCap(macro);
        if (btcAmount > cap) {
            throw new Error(
                `Logic error: amount (${btcAmount} BTC) exceeds allocable Bitcoin supply (${cap}). ` +
                    'Fix the conversion or flow that produced this value.'
            );
        }
        return `₿${formatCompactNumber(btcAmount)}`;
    }
    return formatCompactCurrency(amount);
}

/**
 * Format currency amount based on mode and macro state.
 * When macro.monetaryStandard === 'bitcoin', always formats as BTC (ignores mode).
 */
export function formatCurrency(
    amount: number | null | undefined,
    macro: MacroState | null,
    mode: CurrencyMode
): string {
    if (amount == null || isNaN(amount)) {
        return macro?.monetaryStandard === 'bitcoin' ? '₿0' : '$0.00';
    }
    if (!macro) return `$${amount.toFixed(2)}`;
    const effectiveMode = macro.monetaryStandard === 'bitcoin' ? 'bitcoin' : mode;
    const currencyDisplay = new CurrencyDisplay(effectiveMode);
    const btcPrice = currencyDisplay.getBtcPrice(macro);
    return currencyDisplay.format(amount, btcPrice, macro);
}

/**
 * Format energy throughput (TW/day) for display: compact number + " TW/day" (e.g. 18 TW/day, 1.20M TW/day).
 */
export function formatEnergyThroughputTwPerDay(value: number | null | undefined): string {
    if (value == null || isNaN(value) || value < 0) return '0 TW/day';
    return `${formatCompactNumber(value)} TW/day`;
}
