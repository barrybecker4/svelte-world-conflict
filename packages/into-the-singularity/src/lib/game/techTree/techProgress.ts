import type { MacroState } from '../types';
import type { TechMilestone } from './techTreeMilestones';
import { normalRandom } from '../market/correlations';

const PROGRESS_RAMP_POINTS_PER_YEAR = 20;
const PROGRESS_RANDOM_ADJUSTMENT_RANGE = 0.5;
const UNLOCK_YEAR_STD_DEV_MULTIPLIER = 0.5;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MIN_COMBINED_TECH_EVENT_FACTOR = 0.05;

function combinedTechProgressEventFactor(macro: MacroState): number {
    const factors = macro.techProgressEventFactors;
    if (!factors) return 1;
    const values = Object.values(factors).filter(v => typeof v === 'number' && Number.isFinite(v));
    if (values.length === 0) return 1;
    const product = values.reduce((acc, v) => acc * v, 1);
    return Math.max(MIN_COMBINED_TECH_EVENT_FACTOR, product);
}

export function getOrSampleEffectiveUnlockYear(macro: MacroState, milestone: TechMilestone): number {
    if (!macro.effectiveUnlockYears) macro.effectiveUnlockYears = {};
    let effective = macro.effectiveUnlockYears[milestone.id];
    if (effective == null) {
        const sigma = milestone.variance * UNLOCK_YEAR_STD_DEV_MULTIPLIER;
        const offset = sigma * normalRandom();
        effective = Math.round(milestone.baseUnlockYear + offset);
        macro.effectiveUnlockYears[milestone.id] = effective;
    }
    return effective;
}

export function computeTargetProgress(gameYear: number, effectiveUnlockYear: number): number {
    const yearsUntilExpected = effectiveUnlockYear - gameYear;
    return Math.max(0, Math.min(100, 100 - yearsUntilExpected * PROGRESS_RAMP_POINTS_PER_YEAR));
}

function getLatestPrereqTimeMs(
    milestone: TechMilestone,
    achievedMilestoneDates: Record<string, string> | undefined
): number {
    const dates = achievedMilestoneDates ?? {};
    let latest = 0;
    for (const prereqId of milestone.prerequisites) {
        const time = dates[prereqId] ? new Date(dates[prereqId]).getTime() : 0;
        if (time > latest) latest = time;
    }
    return latest;
}

export function daysSinceLatestPrereq(milestone: TechMilestone, macro: MacroState, gameDate: Date): number {
    const latestMs = getLatestPrereqTimeMs(milestone, macro.achievedMilestoneDates);
    return (gameDate.getTime() - latestMs) / MS_PER_DAY;
}

export function computeProgressDelta(
    milestone: TechMilestone,
    macro: MacroState,
    targetProgress: number,
    gameDate: Date
): number {
    const randomAdjustment = (Math.random() - 0.5) * 2 * PROGRESS_RANDOM_ADJUSTMENT_RANGE;
    const baseDelta = (targetProgress - milestone.globalProgress) * 0.01 + randomAdjustment;
    const categoryMultiplier = macro.techProgressMultiplier?.[milestone.category] ?? 1.0;
    let progressDelta = baseDelta * categoryMultiplier;

    if (milestone.globalProgress >= 100 && targetProgress >= 100 && progressDelta < 0) {
        progressDelta = 0;
    }
    const hasMinDays = milestone.minDaysAfterPrereq != null && milestone.prerequisites.length > 0;
    if (milestone.globalProgress >= 100 && hasMinDays && progressDelta < 0) {
        const daysSince = daysSinceLatestPrereq(milestone, macro, gameDate);
        const minDaysAfterPrereq = milestone.minDaysAfterPrereq;
        if (minDaysAfterPrereq != null && daysSince < minDaysAfterPrereq) {
            progressDelta = 0;
        }
    }
    return progressDelta * combinedTechProgressEventFactor(macro);
}
