/**
 * Purchasing power adjustment for nominal dollar amounts.
 * Aligns fixed-dollar constants (R&D per quality point, marketing per brand point, patent cost)
 * with inflation under fiat and deflation under Bitcoin, matching getEffectiveHumanSalary logic.
 */

import type { MacroState } from '$lib/game/types';

/** Multiplier for base-dollar constants: under inflation, costs rise; under deflation, costs fall. */
export function getPurchasingPowerMultiplier(macro: MacroState): number {
    if (macro.monetaryStandard === 'fiat' || macro.monetaryStandard === 'transitional') {
        return 1 + macro.cumulativeInflation;
    }
    return Math.pow(1 - macro.btcDeflationRate, macro.yearsOnBtcStandard);
}
