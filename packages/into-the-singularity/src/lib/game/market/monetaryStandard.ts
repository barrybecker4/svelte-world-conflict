import type { MacroState } from '$lib/game/types';

export function isFiatOrTransitional(standard: MacroState['monetaryStandard']): boolean {
    return standard === 'fiat' || standard === 'transitional';
}
