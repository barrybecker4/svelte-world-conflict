// Composable for currency formatting that's reactive to mode changes
import { currencyMode } from '$lib/stores/currencyDisplay';
import { CurrencyDisplay } from '$lib/game/currencyDisplay';
import type { MacroState } from '$lib/game/types';

/**
 * Returns a reactive currency formatter function
 * This ensures all currency values update when mode changes
 */
export function useCurrencyFormatter(macro: MacroState | null) {
    $: mode = $currencyMode;
    $: currencyDisplay = new CurrencyDisplay(mode);
    
    return (amount: number | null | undefined): string => {
        if (amount == null || isNaN(amount)) {
            return '$0.00';
        }
        if (!macro) return `$${amount.toFixed(2)}`;
        const btcPrice = currencyDisplay.getBtcPrice(macro);
        return currencyDisplay.format(amount, btcPrice);
    };
}

