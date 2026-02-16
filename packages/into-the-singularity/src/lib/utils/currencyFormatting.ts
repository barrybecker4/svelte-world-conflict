import { CurrencyDisplay } from '$lib/game/currencyDisplay';
import type { MacroState } from '$lib/game/types';
import type { CurrencyMode } from '$lib/game/currencyDisplay';
import { formatCompactCurrency } from '$lib/utils/compactNumberFormatting';

/**
 * Format share price with higher precision for sub-dollar amounts.
 * Uses 4 decimals for values under $0.01 to make penny stocks visible.
 */
export function formatSharePrice(
    amount: number | null | undefined,
    macro: MacroState | null,
    mode: CurrencyMode
): string {
    if (amount == null || isNaN(amount)) {
        return '$0.00';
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
 * Format very large amounts (e.g. global GDP) in compact form: $4.88B, $100.50T, $1.25Q
 */
export function formatLargeCurrency(amount: number | null | undefined): string {
    if (amount == null || isNaN(amount) || amount < 0) return '$0';
    return formatCompactCurrency(amount);
}

/**
 * Format currency amount based on mode and macro state
 * This is a pure function that can be used in reactive statements
 */
export function formatCurrency(
    amount: number | null | undefined,
    macro: MacroState | null,
    mode: CurrencyMode
): string {
    if (amount == null || isNaN(amount)) {
        return '$0.00';
    }
    if (!macro) return `$${amount.toFixed(2)}`;
    const currencyDisplay = new CurrencyDisplay(mode);
    const btcPrice = currencyDisplay.getBtcPrice(macro);
    return currencyDisplay.format(amount, btcPrice, macro);
}
