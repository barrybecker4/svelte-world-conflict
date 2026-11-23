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

export type StallResource = 'mass' | 'energy';

export interface ResourceBarMetrics {
    massRatio: number;
    energyRatio: number;
    massNet: number;
    energyNet: number;
    stalled: boolean;
    massEmpty: boolean;
    energyEmpty: boolean;
    massFull: boolean;
    energyFull: boolean;
    /** Which resource is limiting stall when stalled; null when not stalled. */
    stallResource: StallResource | null;
}

function isEmpty(stock: number): boolean {
    return stock < 1;
}

function isFull(stock: number, storage: number): boolean {
    return stock >= storage - 0.5;
}

/**
 * Approximate which resource limits stallFactor using per-second stock + income vs drain
 * (mirrors computeStall without needing a sim tick).
 */
function stallBottleneck(economy: EconomyState): StallResource {
    const massPressure =
        economy.massDrain > 0 ? (economy.mass + economy.massIncome) / economy.massDrain : Infinity;
    const energyPressure =
        economy.energyDrain > 0
            ? (economy.energy + economy.energyIncome) / economy.energyDrain
            : Infinity;
    return massPressure <= energyPressure ? 'mass' : 'energy';
}

/** Derived Mass/Energy bar fill ratios, net rates, empty/full, and stall bottleneck. */
export function resourceBarMetrics(economy: EconomyState): ResourceBarMetrics {
    const stalled = economy.stallFactor < 0.999;
    return {
        massRatio: Math.min(1, economy.mass / Math.max(1, economy.massStorage)),
        energyRatio: Math.min(1, economy.energy / Math.max(1, economy.energyStorage)),
        massNet: economy.massIncome - economy.massDrain * economy.stallFactor,
        energyNet: economy.energyIncome - economy.energyDrain * economy.stallFactor,
        stalled,
        massEmpty: isEmpty(economy.mass),
        energyEmpty: isEmpty(economy.energy),
        massFull: isFull(economy.mass, economy.massStorage),
        energyFull: isFull(economy.energy, economy.energyStorage),
        stallResource: stalled ? stallBottleneck(economy) : null
    };
}
