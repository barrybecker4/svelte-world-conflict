import { CurrencyDisplay } from '$lib/game/currencyDisplay';
import type { MacroState } from '$lib/game/types';
import type { CurrencyMode } from '$lib/game/currencyDisplay';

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
    return currencyDisplay.format(amount, btcPrice);
}
