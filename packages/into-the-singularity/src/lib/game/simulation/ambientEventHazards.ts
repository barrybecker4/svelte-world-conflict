import type { MacroState } from '#lib/game/types.js';

function clamp01(x: number): number {
    return Math.min(1, Math.max(0, x));
}

/**
 * Multiplier ≥ 1 on ambient daily event rates from macro stress (unemployment, inflation, fear, instability).
 * Capped so tuning stays bounded.
 */
export function ambientMacroStressMultiplier(macro: MacroState, sensitivity: number): number {
    if (sensitivity <= 0) return 1;
    const un = clamp01((macro.unemploymentRate - 0.04) / 0.12);
    const inf = clamp01((macro.inflationRate - 0.02) / 0.2);
    const fear = clamp01(macro.fearIndex / 75);
    const instab = clamp01((0.85 - Math.min(1, Math.max(0, macro.politicalStability))) / 0.45);
    const combined = 0.45 * un + 0.35 * inf + 0.3 * fear + 0.25 * instab;
    return Math.min(4, 1 + sensitivity * combined);
}
