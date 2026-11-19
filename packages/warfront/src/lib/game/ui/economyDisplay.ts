import type { EconomyState } from '#lib/game/entities/gameTypes.js';

/** Format a stockpile amount for the Mass/Energy bar. */
export function formatResourceStock(n: number): string {
    return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.floor(n));
}

/** Format a signed net rate for the Mass/Energy bar (e.g. +12.5, -3). */
export function formatSignedRate(n: number): string {
    const rounded = Math.round(n * 10) / 10;
    return `${rounded >= 0 ? '+' : ''}${rounded}`;
}

/** Format an absolute income/rate for structure tooltips (no leading +). */
export function formatRate(n: number): string {
    const rounded = Math.round(n * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export interface ResourceBarMetrics {
    massRatio: number;
    energyRatio: number;
    massNet: number;
    energyNet: number;
    stalled: boolean;
}

/** Derived Mass/Energy bar fill ratios, net rates, and stall flag. */
export function resourceBarMetrics(economy: EconomyState): ResourceBarMetrics {
    return {
        massRatio: Math.min(1, economy.mass / Math.max(1, economy.massStorage)),
        energyRatio: Math.min(1, economy.energy / Math.max(1, economy.energyStorage)),
        massNet: economy.massIncome - economy.massDrain * economy.stallFactor,
        energyNet: economy.energyIncome - economy.energyDrain * economy.stallFactor,
        stalled: economy.stallFactor < 0.999
    };
}
