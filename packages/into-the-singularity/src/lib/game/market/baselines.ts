import type { MacroState } from '#lib/game/types.js';

export function getInflationAdjustedBaseline(
    macro: MacroState,
    initialValue: number | undefined,
    defaultValue: number
): number {
    const base = (initialValue ?? defaultValue) * (1 + macro.cumulativeInflation);
    if (macro.monetaryStandard === 'bitcoin' && (macro.btcPerDollarAtTransition ?? 0) > 0) {
        return base * macro.btcPerDollarAtTransition!;
    }
    return base;
}
