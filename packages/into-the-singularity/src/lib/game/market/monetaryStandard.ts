import type { MacroState } from '#lib/game/types.js';

export function isFiatOrTransitional(standard: MacroState['monetaryStandard']): boolean {
    return standard === 'fiat' || standard === 'transitional';
}
