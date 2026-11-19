// Bitcoin volatility: adoption-scaled and clustering

import type { MacroState } from '#lib/game/types.js';

/**
 * Bitcoin large-move volatility cluster duration.
 *The updater imports this constant (see `market/updater/priceComputation`).
 */
export const VOLATILITY_CLUSTER_DAYS = 14;

/**
 * Annual volatility for Bitcoin, scaled down by adoption (more adoption = less volatility).
 */
export function getBitcoinAnnualVolatility(macro: MacroState, baseVolatility: number): number {
    return baseVolatility * (1 - macro.bitcoinAdoption / 200);
}
