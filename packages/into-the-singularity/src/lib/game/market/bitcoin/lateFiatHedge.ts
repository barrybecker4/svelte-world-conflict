import type { MacroState } from '#lib/game/types.js';
import { isFiatOrTransitional } from '../monetaryStandard';

function smoothstep01(t: number, edge0: number, edge1: number): number {
    if (t <= edge0) return 0;
    if (t >= edge1) return 1;
    const x = (t - edge0) / (edge1 - edge0);
    return x * x * (3 - 2 * x);
}

/**
 * Late fiat / transitional: 0–1 weight for extra BTC inflation hedge vs other assets.
 * Rises with cumulativeInflation, bitcoinAdoption, and near-term transition (transitional standard).
 */
export function getLateFiatBitcoinHedgeRegimeWeight(macro: MacroState): number {
    if (!isFiatOrTransitional(macro.monetaryStandard)) return 0;
    const cumW = smoothstep01(macro.cumulativeInflation ?? 0, 0.12, 0.95);
    const adoptW = smoothstep01(macro.bitcoinAdoption, 32, 74);
    const transitionBoost = macro.monetaryStandard === 'transitional' ? 1 : smoothstep01(macro.bitcoinAdoption, 52, 68);
    const near = 0.55 + 0.45 * transitionBoost;
    return Math.min(1, cumW * adoptW * near);
}
