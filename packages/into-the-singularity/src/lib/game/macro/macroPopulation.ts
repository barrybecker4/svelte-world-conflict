// Weekly global population growth toward a ceiling (~11B by 2080); colonization raises ceiling

import type { MacroState } from '../types';

const POPULATION_CEILING_DEFAULT = 15_000_000_000;
const POPULATION_CEILING_WITH_COLONIZATION = 25_000_000_000;
const COLONIZATION_MILESTONES = ['mars_colony'];
const BASE_ANNUAL_GROWTH_RATE = 0.02;
const WEEKS_PER_YEAR = 52;
const MIN_POPULATION = 1_000_000;
const BIOLOGICAL_POST_UPLOAD_ANNUAL_DECLINE = 0.32;
const DIGITAL_BASE_ANNUAL_GROWTH = 0.22;
const DIGITAL_GROWTH_ACCELERATION_PER_YEAR = 0.02;
const MAX_DIGITAL_ANNUAL_GROWTH = 0.65;
const UPLOAD_UNLOCK_MILESTONE = 'consciousness_upload';
const BIOLOGICAL_END_EVENT = 'uploaded_humans_extinguish_biologicals';

function getPopulationCeiling(macro: MacroState): number {
    const hasColonization = COLONIZATION_MILESTONES.some(milestone => macro.achievedMilestones.includes(milestone));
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

function uploadsEnabled(macro: MacroState): boolean {
    return macro.achievedMilestones.includes(UPLOAD_UNLOCK_MILESTONE);
}

function biologicalHumanityEnded(macro: MacroState): boolean {
    return (macro.occurredEventIds ?? []).includes(BIOLOGICAL_END_EVENT);
}

function syncPopulationBuckets(macro: MacroState): void {
    const biological = Math.max(0, macro.biologicalHumanPopulation ?? macro.globalPopulation ?? 0);
    const digital = Math.max(0, macro.digitalHumanPopulation ?? 0);
    macro.biologicalHumanPopulation = biological;
    macro.digitalHumanPopulation = digital;
    macro.globalPopulation = biological + digital;
}

export function updateGlobalPopulation(macro: MacroState, _currentDate: Date): void {
    syncPopulationBuckets(macro);
    const ceiling = getPopulationCeiling(macro);
    if (macro.globalPopulation <= 0) return;

    const previousBiological = Math.max(0, macro.biologicalHumanPopulation ?? 0);
    let biologicalPopulation = previousBiological;
    let digitalPopulation = Math.max(0, macro.digitalHumanPopulation ?? 0);

    if (biologicalHumanityEnded(macro)) {
        const weeklyDeclineFactor = 1 - BIOLOGICAL_POST_UPLOAD_ANNUAL_DECLINE / WEEKS_PER_YEAR;
        biologicalPopulation = Math.max(0, biologicalPopulation * Math.max(0.01, weeklyDeclineFactor));
    } else if (biologicalPopulation > 0 && biologicalPopulation < ceiling) {
        const weeklyFactor = computeWeeklyGrowthFactor(macro, ceiling);
        const rawNewPopulation = biologicalPopulation * weeklyFactor;
        biologicalPopulation = clampPopulationToRange(rawNewPopulation, ceiling);
    }

    if (uploadsEnabled(macro)) {
        if (digitalPopulation <= 0) {
            digitalPopulation = 5_000_000;
        }
        const yearsSinceUpload = Math.max(0, macro.yearsElapsed);
        const annualDigitalGrowth = Math.min(
            MAX_DIGITAL_ANNUAL_GROWTH,
            DIGITAL_BASE_ANNUAL_GROWTH + yearsSinceUpload * DIGITAL_GROWTH_ACCELERATION_PER_YEAR
        );
        const weeklyDigitalFactor = 1 + annualDigitalGrowth / WEEKS_PER_YEAR;
        digitalPopulation = Math.max(0, digitalPopulation * weeklyDigitalFactor);
    }

    macro.biologicalHumanPopulation = biologicalPopulation;
    macro.digitalHumanPopulation = digitalPopulation;
    syncPopulationBuckets(macro);

    if (previousBiological > 0) {
        const biologicalGrowthFactor = (macro.biologicalHumanPopulation ?? 0) / previousBiological;
        macro.laborForce = Math.max(0, macro.laborForce * biologicalGrowthFactor);
    }
}
