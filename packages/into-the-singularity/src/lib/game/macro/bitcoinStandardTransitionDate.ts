import type { MacroState } from '$lib/game/types';

export function parseMacroTransitionDate(
    macro: Pick<MacroState, 'bitcoinStandardTransitionDate'> | null | undefined
): Date | null {
    if (!macro?.bitcoinStandardTransitionDate) return null;
    const d = macro.bitcoinStandardTransitionDate;
    return d instanceof Date ? d : new Date(d as unknown as string);
}
