// Bitcoin volatility: adoption-scaled and clustering

import type { MacroState } from '$lib/game/types';

/** Days of elevated volatility after a large move (volatility clustering). */
export const VOLATILITY_CLUSTER_DAYS = 7;

/**
 * Annual volatility for Bitcoin, scaled down by adoption (more adoption = less volatility).
 */
export function getBitcoinAnnualVolatility(macro: MacroState, baseVolatility: number): number {
    return baseVolatility * (1 - macro.bitcoinAdoption / 200);
}
