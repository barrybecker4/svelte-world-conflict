// Weekly global population growth toward a ceiling (~11B by 2080); colonization raises ceiling

import type { MacroState } from '../types';

const POPULATION_CEILING_DEFAULT = 11_000_000_000;
const POPULATION_CEILING_WITH_COLONIZATION = 20_000_000_000;
const COLONIZATION_MILESTONES = ['mars_colony'];
const BASE_ANNUAL_GROWTH_RATE = 0.02;
const WEEKS_PER_YEAR = 52;
const MIN_POPULATION = 1_000_000;

/**
 * Get population ceiling based on achieved milestones (colonization allows higher ceiling).
 */
function getPopulationCeiling(macro: MacroState): number {
    const hasColonization = COLONIZATION_MILESTONES.some((m) => macro.achievedMilestones.includes(m));
    return hasColonization ? POPULATION_CEILING_WITH_COLONIZATION : POPULATION_CEILING_DEFAULT;
}

/**
 * Update global population and labor force once per week.
 * Growth slows as population approaches ceiling (~11B by ~2080); colonization raises ceiling.
 */
export function updateGlobalPopulation(macro: MacroState, currentDate: Date): void {
    const ceiling = getPopulationCeiling(macro);
    if (macro.globalPopulation <= 0 || macro.globalPopulation >= ceiling) {
        return;
    }

    const multiplier = macro.populationGrowthRateMultiplier ?? 1.0;
    const headroom = 1 - macro.globalPopulation / ceiling;
    const annualRate = Math.max(0, BASE_ANNUAL_GROWTH_RATE * headroom) * multiplier;
    const weeklyFactor = 1 + annualRate / WEEKS_PER_YEAR;

    const newPopulation = Math.min(
        ceiling,
        Math.max(MIN_POPULATION, macro.globalPopulation * weeklyFactor)
    );
    const growthFactor = newPopulation / macro.globalPopulation;

    macro.globalPopulation = newPopulation;
    macro.laborForce = Math.max(0, macro.laborForce * growthFactor);
}
