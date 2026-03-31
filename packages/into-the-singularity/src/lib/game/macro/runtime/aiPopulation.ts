import type { MacroState } from '$lib/game/types';
import type { GlobalAIPopulation } from '$lib/game/types/macro';

const ONE_MILLION = 1_000_000;
const GROWTH_YEARS = 5;

type PopulationTier = keyof GlobalAIPopulation['byTier'];

interface TierWeights {
    assistant: number;
    worker: number;
    manager: number;
    executive: number;
}

function createEmptyPopulation(): GlobalAIPopulation {
    return {
        total: 0,
        byTier: {
            assistant: 0,
            worker: 0,
            manager: 0,
            executive: 0
        }
    };
}

function getGrowthFactor(yearsSince2024: number): number {
    return Math.pow(10, yearsSince2024 / GROWTH_YEARS);
}

function computePopulationTotal(yearsSince2024: number): number {
    return Math.floor(ONE_MILLION * getGrowthFactor(yearsSince2024));
}

function computeTierWeights(yearsSince2024: number, growthFactor: number): TierWeights {
    const workerOffset = Math.max(0, yearsSince2024 - 3);
    const managerOffset = Math.max(0, yearsSince2024 - 11);
    const executiveOffset = Math.max(0, yearsSince2024 - 13);
    return {
        assistant: 800_000 * growthFactor,
        worker: (150_000 * growthFactor * workerOffset) / 10,
        manager: (40_000 * growthFactor * managerOffset) / 10,
        executive: (10_000 * growthFactor * executiveOffset) / 10
    };
}

function assignRemainingPopulation(
    normalized: GlobalAIPopulation['byTier'],
    remaining: number
): GlobalAIPopulation['byTier'] {
    if (remaining <= 0) return normalized;
    return {
        ...normalized,
        assistant: normalized.assistant + remaining
    };
}

function normalizeTierWeights(total: number, weights: TierWeights): GlobalAIPopulation['byTier'] {
    const rawTotal = Object.values(weights).reduce((sum, value) => sum + value, 0);
    if (rawTotal <= 0) return createEmptyPopulation().byTier;

    const normalizedEntries = Object.entries(weights).map(([tier, value]) => {
        const scaled = Math.floor((value / rawTotal) * total);
        return [tier as PopulationTier, scaled] as const;
    });

    const normalized = Object.fromEntries(normalizedEntries) as GlobalAIPopulation['byTier'];
    const assignedTotal = Object.values(normalized).reduce((sum, value) => sum + value, 0);
    return assignRemainingPopulation(normalized, total - assignedTotal);
}

function ensurePopulation(macro: MacroState): GlobalAIPopulation {
    const currentPopulation = macro.globalAIPopulation;
    if (currentPopulation && typeof currentPopulation === 'object') return currentPopulation;

    const emptyPopulation = createEmptyPopulation();
    macro.globalAIPopulation = emptyPopulation;
    return emptyPopulation;
}

function achieved(macro: MacroState): string[] {
    return macro.achievedMilestones ?? [];
}

function getProductivityCap(macro: MacroState): number {
    const m = achieved(macro);
    if (m.includes('asi')) return 2.5;
    if (m.includes('agi')) return 2.0;
    return 1.0;
}

function computeProductivityGain(totalAiPopulation: number, laborForce: number): number {
    if (laborForce <= 0) return 0;
    return (totalAiPopulation / laborForce) * 0.1;
}

/** Cumulative macro productivity bump from structured AI milestones (single source of truth; not stackable with duplicate tech effects). */
export function getMilestoneStructuredAIBonus(macro: MacroState): number {
    const m = achieved(macro);
    let bonus = 0;
    if (m.includes('proto_agi')) bonus += 0.1;
    if (m.includes('agi')) bonus += 0.15;
    if (m.includes('asi')) bonus += 0.25;
    return bonus;
}

/** Multiplier on effective AI workforce share when major AI milestones unlock (visible kink on world charts). */
export function getMilestoneAIWorkforceShareMultiplier(macro: MacroState): number {
    const m = achieved(macro);
    let mult = 1;
    if (m.includes('proto_agi')) mult += 0.08;
    if (m.includes('agi')) mult += 0.12;
    if (m.includes('asi')) mult += 0.18;
    return mult;
}

export function updateAiProductivityGain(macro: MacroState): void {
    const population = ensurePopulation(macro);
    const rawProductivityGain = computeProductivityGain(population.total, macro.laborForce);
    const bonus = getMilestoneStructuredAIBonus(macro);
    macro.aiProductivityGain = Math.min(getProductivityCap(macro), rawProductivityGain + bonus);
}

export function updateGlobalAIPopulation(macro: MacroState, gameYear: number): void {
    const yearsSince2024 = gameYear - 2024;
    const total = computePopulationTotal(yearsSince2024);
    const growthFactor = getGrowthFactor(yearsSince2024);
    const tierWeights = computeTierWeights(yearsSince2024, growthFactor);
    const population = ensurePopulation(macro);

    population.total = total;
    population.byTier = normalizeTierWeights(total, tierWeights);
    updateAiProductivityGain(macro);
}
