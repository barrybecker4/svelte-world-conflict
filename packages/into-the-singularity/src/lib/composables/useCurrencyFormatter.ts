// Composable for currency formatting that's reactive to mode changes
import { CurrencyDisplay } from '$lib/game/utils/currencyDisplay';
import type { MacroState } from '$lib/game/types';
import { currencyMode } from '$lib/stores/currencyDisplay';
import { get } from 'svelte/store';

/**
 * Returns a reactive currency formatter function
 * This ensures all currency values update when mode changes
 */
export function useCurrencyFormatter(macro: MacroState | null) {
    return (amount: number | null | undefined): string => {
        if (amount == null || isNaN(amount)) return '$0.00';
        if (!macro) {
            const fixed = amount.toFixed(2);
            return `$${fixed}`;
        }
        const mode = get(currencyMode);
        const currencyDisplay = new CurrencyDisplay(mode);
        const btcPrice = currencyDisplay.getBtcPrice(macro);
        return currencyDisplay.format(amount, btcPrice, macro);
    };
}
