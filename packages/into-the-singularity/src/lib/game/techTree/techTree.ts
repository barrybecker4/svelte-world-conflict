// Tech tree structure and R&D application

import type { Company, MacroState, Industry } from '../types';
import { INDUSTRIES } from '../constants';
import { TECH_MILESTONES } from './techTreeMilestones';
import { RD_BASE_COST_PER_PERCENT, FIRST_MOVER_BONUS } from '../constants/gameConstants';
import { addDays } from '../utils/dateUtils';
import { normalRandom } from '../market/correlations';
import type { TechEffect, TechMilestone } from './techTreeMilestones';
export type { TechCategory, TechEffect, TechMilestone } from './techTreeMilestones';
export {
    TECH_MILESTONES,
    TECH_CATEGORIES,
    getMilestone,
    getMilestoneUnlockStatus,
    getMilestoneProgress,
    getMilestonesByCategory
} from './techTreeMilestones';
export { calculateTechTreeLayout } from './techTreeLayout';

/** Progress points lost per year before expected unlock. Ramp from 0% to 100% is 100/this many years (e.g. 20 => 5-year ramp). */
const PROGRESS_RAMP_POINTS_PER_YEAR = 20;

/** Daily random adjustment to progress: ±this value so unlock can occur between year boundaries. */
const PROGRESS_RANDOM_ADJUSTMENT_RANGE = 0.5;

/** Multiplier on milestone.variance for effective unlock year std dev. 0.5 => ~95% of unlocks in baseUnlockYear ± 2*variance. */
const UNLOCK_YEAR_STD_DEV_MULTIPLIER = 0.5;

/**
 * Get or sample effective unlock year for a milestone (normal distribution around baseUnlockYear).
 * Stored in macro.effectiveUnlockYears so the same game gets the same year every time.
 */
function getOrSampleEffectiveUnlockYear(macro: MacroState, milestone: TechMilestone): number {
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

/**
 * Apply R&D investment to a tech milestone
 */
export function applyRDInvestment(company: Company, rdSpend: number, targetMilestone: string, macro: MacroState): void {
    const milestone = TECH_MILESTONES.find(m => m.id === targetMilestone);
    if (!milestone) return;

    // Check prerequisites
    const prereqsMet = milestone.prerequisites.every(
        p => company.techState.unlockedMilestones.includes(p) || macro.achievedMilestones.includes(p)
    );
    if (!prereqsMet) return;

    // Calculate progress: $10M = 1% progress
    const progressIncrement = (rdSpend / RD_BASE_COST_PER_PERCENT) * company.techState.rdEfficiency;

    const currentProgress = company.techState.milestoneProgress.get(targetMilestone) || 0;
    const newProgress = Math.min(100, currentProgress + progressIncrement);
    company.techState.milestoneProgress.set(targetMilestone, newProgress);

    // First mover bonus if unlocked before global
    if (
        newProgress >= 100 &&
        milestone.globalProgress < 100 &&
        !company.techState.unlockedMilestones.includes(targetMilestone)
    ) {
        company.techState.unlockedMilestones.push(targetMilestone);
        company.techState.firstMoverBonuses.set(targetMilestone, FIRST_MOVER_BONUS);
    }

    // Track cumulative R&D spend
    company.techState.cumulativeRDSpend += rdSpend;
}

/**
 * Advance global tech progress
 * Called daily in simulation
 */
export function advanceGlobalTech(macro: MacroState, gameDate: Date): void {
    const gameYear = gameDate.getFullYear();

    for (const milestone of TECH_MILESTONES) {
        if (macro.achievedMilestones.includes(milestone.id)) continue;

        const prereqsMet = milestone.prerequisites.every(p => macro.achievedMilestones.includes(p));
        if (!prereqsMet) continue;

        const effectiveUnlockYear = getOrSampleEffectiveUnlockYear(macro, milestone);
        const yearsUntilExpected = effectiveUnlockYear - gameYear;
        const targetProgress = Math.max(
            0,
            Math.min(100, 100 - yearsUntilExpected * PROGRESS_RAMP_POINTS_PER_YEAR)
        );

        const randomAdjustment = (Math.random() - 0.5) * 2 * PROGRESS_RANDOM_ADJUSTMENT_RANGE;
        const baseDelta = (targetProgress - milestone.globalProgress) * 0.01 + randomAdjustment;
        const categoryMultiplier = macro.techProgressMultiplier?.[milestone.category] ?? 1.0;
        let progressDelta = baseDelta * categoryMultiplier;

        if (
            milestone.globalProgress >= 100 &&
            targetProgress >= 100 &&
            progressDelta < 0
        ) {
            progressDelta = 0;
        }

        if (
            milestone.globalProgress >= 100 &&
            milestone.minDaysAfterPrereq != null &&
            milestone.prerequisites.length > 0
        ) {
            const dates = macro.achievedMilestoneDates ?? {};
            let latestPrereqTime = 0;
            for (const p of milestone.prerequisites) {
                const t = dates[p] ? new Date(dates[p]).getTime() : 0;
                if (t > latestPrereqTime) latestPrereqTime = t;
            }
            const daysSince =
                (gameDate.getTime() - latestPrereqTime) / (24 * 60 * 60 * 1000);
            if (daysSince < milestone.minDaysAfterPrereq && progressDelta < 0) {
                progressDelta = 0;
            }
        }

        milestone.globalProgress = Math.max(0, Math.min(100, milestone.globalProgress + progressDelta));

        if (milestone.globalProgress >= 100) {
            if (milestone.minDaysAfterPrereq != null && milestone.prerequisites.length > 0) {
                const dates = macro.achievedMilestoneDates ?? {};
                let latestPrereqTime = 0;
                for (const p of milestone.prerequisites) {
                    const t = dates[p] ? new Date(dates[p]).getTime() : 0;
                    if (t > latestPrereqTime) latestPrereqTime = t;
                }
                const daysSince =
                    (gameDate.getTime() - latestPrereqTime) / (24 * 60 * 60 * 1000);
                if (daysSince < milestone.minDaysAfterPrereq) {
                    milestone.globalProgress = 100;
                    continue;
                }
            }
            macro.achievedMilestones.push(milestone.id);
            if (!macro.achievedMilestoneDates) macro.achievedMilestoneDates = {};
            macro.achievedMilestoneDates[milestone.id] = gameDate.toISOString();
            applyTechMilestoneEffects(macro, milestone, gameDate);
        }
    }
}

/**
 * Apply tech milestone effects to macro state when a milestone unlocks
 */
function applyTechMilestoneEffects(macro: MacroState, milestone: TechMilestone, gameDate: Date): void {
    for (const effect of milestone.effects) {
        switch (effect.type) {
            case 'tam_multiply':
                if (effect.target && effect.target in INDUSTRIES) {
                    const mods = macro.industryTAMModifiers ?? {};
                    macro.industryTAMModifiers = mods;
                    mods[effect.target as Industry] = (mods[effect.target as Industry] ?? 1.0) * (effect.factor ?? 1.0);
                }
                break;
            case 'tam_collapse':
                if (effect.target && effect.target in INDUSTRIES) {
                    const mods = macro.industryTAMModifiers ?? {};
                    macro.industryTAMModifiers = mods;
                    mods[effect.target as Industry] = 0.01;
                }
                break;
            case 'macro_change':
                if (effect.macroField && effect.macroValue !== undefined) {
                    if (effect.macroField === 'singularityReached') {
                        macro.singularityEventScheduledFor = addDays(gameDate, 7);
                        break;
                    }
                    const m = macro as unknown as Record<string, number>;
                    const current = m[effect.macroField] ?? 0;
                    let newVal = current + effect.macroValue;
                    if (effect.macroField === 'marketSentiment') {
                        newVal = Math.max(0, Math.min(1, newVal));
                    }
                    if (effect.macroField === 'bitcoinAdoption') {
                        newVal = Math.max(0, Math.min(100, newVal));
                    }
                    if (effect.macroField === 'unemploymentRate') {
                        newVal = Math.max(0, Math.min(1, newVal));
                    }
                    m[effect.macroField] = newVal;
                }
                break;
            case 'unlock_capability':
                break;
        }
    }
}
