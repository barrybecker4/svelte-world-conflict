import type { MacroState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';

export function getStructuralRegimeMultiplier(asset: TradableAsset, macro: MacroState): number {
    const shifts = macro.structuralRegimeShifts;
    if (!shifts || Object.keys(shifts).length === 0) return 0;

    let total = 0;
    for (const entry of Object.values(shifts)) {
        const multiplier = entry.assetMultipliers[asset];
        if (multiplier !== undefined && multiplier !== null) {
            total += multiplier;
        }
    }
    return total;
}

export function decayStructuralRegimeShifts(macro: MacroState): void {
    const shifts = macro.structuralRegimeShifts;
    if (!shifts) return;

    for (const key of Object.keys(shifts)) {
        const entry = shifts[key];
        entry.remainingYears -= 1;
        if (entry.remainingYears <= 0) {
            delete shifts[key];
            continue;
        }

        for (const asset of Object.keys(entry.assetMultipliers) as TradableAsset[]) {
            const current = entry.assetMultipliers[asset];
            if (current !== undefined) {
                entry.assetMultipliers[asset] = current * (1 - entry.decayRate);
            }
        }
    }
}
