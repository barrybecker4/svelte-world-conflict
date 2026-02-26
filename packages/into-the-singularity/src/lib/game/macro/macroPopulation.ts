// Weekly global population growth toward a ceiling (~11B by 2080); colonization raises ceiling

import type { MacroState } from '../types';

const POPULATION_CEILING_DEFAULT = 11_000_000_000;
const POPULATION_CEILING_WITH_COLONIZATION = 20_000_000_000;
const COLONIZATION_MILESTONES = ['mars_colony'];
const BASE_ANNUAL_GROWTH_RATE = 0.02;
const WEEKS_PER_YEAR = 52;
const MIN_POPULATION = 1_000_000;

function getPopulationCeiling(macro: MacroState): number {
    const hasColonization = COLONIZATION_MILESTONES.some(milestone =>
        macro.achievedMilestones.includes(milestone)
    );
    if (hasColonization) return POPULATION_CEILING_WITH_COLONIZATION;
    return POPULATION_CEILING_DEFAULT;
}

function computeWeeklyGrowthFactor(macro: MacroState, ceiling: number): number {
    const multiplier = macro.populationGrowthRateMultiplier ?? 1.0;
    const headroom = 1 - macro.globalPopulation / ceiling;
    const annualRate = Math.max(0, BASE_ANNUAL_GROWTH_RATE * headroom) * multiplier;
    return 1 + annualRate / WEEKS_PER_YEAR;
}

function clampPopulationToRange(rawPopulation: number, ceiling: number): number {
    return Math.min(ceiling, Math.max(MIN_POPULATION, rawPopulation));
}

export function updateGlobalPopulation(macro: MacroState, _currentDate: Date): void {
    const ceiling = getPopulationCeiling(macro);
    if (macro.globalPopulation <= 0 || macro.globalPopulation >= ceiling) return;

    const weeklyFactor = computeWeeklyGrowthFactor(macro, ceiling);
    const rawNewPopulation = macro.globalPopulation * weeklyFactor;
    const newPopulation = clampPopulationToRange(rawNewPopulation, ceiling);
    const growthFactor = newPopulation / macro.globalPopulation;

    macro.globalPopulation = newPopulation;
    macro.laborForce = Math.max(0, macro.laborForce * growthFactor);
}
