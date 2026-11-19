// Currency display store - manages fiat/Bitcoin toggle

import { writable, type Writable } from 'svelte/store';
import type { CurrencyMode } from '#lib/game/utils/currencyDisplay.js';

export const currencyMode: Writable<CurrencyMode> = writable('fiat');

/**
 * Toggle between fiat and Bitcoin display
 */
export function toggleCurrencyMode(): void {
    currencyMode.update(mode => (mode === 'fiat' ? 'bitcoin' : 'fiat'));
}

/**
 * Set currency mode
 */
export function setCurrencyMode(mode: CurrencyMode): void {
    currencyMode.set(mode);
}
