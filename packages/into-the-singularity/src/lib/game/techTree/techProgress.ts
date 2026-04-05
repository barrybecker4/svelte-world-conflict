import type { MacroState } from '../types';
import type { TechMilestone } from './techTreeMilestonesTypes';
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

function requiresPrereqDatesForMinDaysGate(milestone: TechMilestone): boolean {
    return milestone.minDaysAfterPrereq != null && milestone.prerequisites.length > 0;
}

function getLatestPrereqTimeMs(
    milestone: TechMilestone,
    achievedMilestoneDates: Record<string, string> | undefined
): number | null {
    const dates = achievedMilestoneDates ?? {};
    if (requiresPrereqDatesForMinDaysGate(milestone)) {
        let latest = 0;
        for (const prereqId of milestone.prerequisites) {
            const iso = dates[prereqId];
            if (!iso) return null;
            const time = new Date(iso).getTime();
            if (!Number.isFinite(time)) return null;
            if (time > latest) latest = time;
        }
        return latest;
    }
    let latest = 0;
    for (const prereqId of milestone.prerequisites) {
        const iso = dates[prereqId];
        const time = iso ? new Date(iso).getTime() : 0;
        if (time > latest) latest = time;
    }
    return latest;
}

/** Null if min-days gating applies but a prerequisite achievement date is missing. */
export function daysSinceLatestPrereq(milestone: TechMilestone, macro: MacroState, gameDate: Date): number | null {
    const latestMs = getLatestPrereqTimeMs(milestone, macro.achievedMilestoneDates);
    if (latestMs === null) return null;
    return (gameDate.getTime() - latestMs) / MS_PER_DAY;
}

function clampNegativeDeltaWhenLockedAt100(
    milestone: TechMilestone,
    macro: MacroState,
    targetProgress: number,
    progressDelta: number,
    gameDate: Date
): number {
    if (milestone.globalProgress >= 100 && targetProgress >= 100 && progressDelta < 0) {
        return 0;
    }
    const hasMinDays = milestone.minDaysAfterPrereq != null && milestone.prerequisites.length > 0;
    if (milestone.globalProgress >= 100 && hasMinDays && progressDelta < 0) {
        const daysSince = daysSinceLatestPrereq(milestone, macro, gameDate);
        const minDaysAfterPrereq = milestone.minDaysAfterPrereq;
        if (minDaysAfterPrereq != null && (daysSince === null || daysSince < minDaysAfterPrereq)) {
            return 0;
        }
    }
    return progressDelta;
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
    progressDelta = clampNegativeDeltaWhenLockedAt100(milestone, macro, targetProgress, progressDelta, gameDate);
    return progressDelta * combinedTechProgressEventFactor(macro);
}
