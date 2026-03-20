// Tech tree structure and R&D application

import type { Company, MacroState, Industry } from '../types';
import { INDUSTRIES } from '../constants';
import { TECH_MILESTONES } from './techTreeMilestones';
import { RD_BASE_COST_PER_PERCENT, FIRST_MOVER_BONUS } from '../constants/gameConstants';
import { addDays } from '../utils/dateUtils';
import type { TechEffect, TechMilestone } from './techTreeMilestones';
import {
    computeProgressDelta,
    computeTargetProgress,
    daysSinceLatestPrereq,
    getOrSampleEffectiveUnlockYear
} from './techProgress';
export type { TechCategory, TechEffect, TechMilestone } from './techTreeMilestones';
export {
    TECH_MILESTONES,
    TECH_CATEGORIES,
    getMilestone,
    getMilestoneRamifications,
    getMilestoneUnlockStatus,
    getMilestoneProgress,
    getMilestonesByCategory
} from './techTreeMilestones';
export { calculateTechTreeLayout } from './techTreeLayout';


function canAchieveMilestoneNow(milestone: TechMilestone, macro: MacroState, gameDate: Date): boolean {
    if (milestone.globalProgress < 100) return false;
    if (milestone.minDaysAfterPrereq == null || milestone.prerequisites.length === 0) {
        return true;
    }
    const daysSince = daysSinceLatestPrereq(milestone, macro, gameDate);
    return daysSince >= milestone.minDaysAfterPrereq;
}

function tryAchieveMilestone(macro: MacroState, milestone: TechMilestone, gameDate: Date): void {
    if (!canAchieveMilestoneNow(milestone, macro, gameDate)) return;

    macro.achievedMilestones.push(milestone.id);
    if (!macro.achievedMilestoneDates) macro.achievedMilestoneDates = {};
    macro.achievedMilestoneDates[milestone.id] = gameDate.toISOString();
    applyTechMilestoneEffects(macro, milestone, gameDate);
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
        const targetProgress = computeTargetProgress(gameYear, effectiveUnlockYear);
        const progressDelta = computeProgressDelta(milestone, macro, targetProgress, gameDate);

        milestone.globalProgress = Math.max(
            0,
            Math.min(100, milestone.globalProgress + progressDelta)
        );

        if (milestone.globalProgress >= 100) {
            if (!canAchieveMilestoneNow(milestone, macro, gameDate)) {
                milestone.globalProgress = 100;
                continue;
            }
            tryAchieveMilestone(macro, milestone, gameDate);
        }
    }
}

function clampMacroField(macro: MacroState, field: string, value: number): number {
    if (field === 'marketSentiment') return Math.max(0, Math.min(1, value));
    if (field === 'bitcoinAdoption') return Math.max(0, Math.min(100, value));
    if (field === 'unemploymentRate') return Math.max(0, Math.min(1, value));
    return value;
}

function applyTamMultiply(macro: MacroState, effect: { target?: string; factor?: number }): void {
    if (!effect.target || !(effect.target in INDUSTRIES)) return;
    const mods = macro.industryTAMModifiers ?? (macro.industryTAMModifiers = {});
    const current = mods[effect.target as Industry] ?? 1.0;
    mods[effect.target as Industry] = current * (effect.factor ?? 1.0);
}

function applyTamCollapse(macro: MacroState, effect: { target?: string }): void {
    if (!effect.target || !(effect.target in INDUSTRIES)) return;
    const mods = macro.industryTAMModifiers ?? (macro.industryTAMModifiers = {});
    mods[effect.target as Industry] = 0.01;
}

function applyMacroChange(
    macro: MacroState,
    effect: { macroField?: string; macroValue?: number },
    gameDate: Date
): void {
    if (!effect.macroField || effect.macroValue === undefined) return;

    if (effect.macroField === 'singularityReached') {
        macro.singularityEventScheduledFor = addDays(gameDate, 7);
        return;
    }

    const record = macro as unknown as Record<string, number>;
    const current = record[effect.macroField] ?? 0;
    const raw = current + effect.macroValue;
    record[effect.macroField] = clampMacroField(macro, effect.macroField, raw);
}

function applyTechMilestoneEffects(macro: MacroState, milestone: TechMilestone, gameDate: Date): void {
    for (const effect of milestone.effects) {
        if (effect.type === 'tam_multiply') {
            applyTamMultiply(macro, effect);
            continue;
        }
        if (effect.type === 'tam_collapse') {
            applyTamCollapse(macro, effect);
            continue;
        }
        if (effect.type === 'macro_change') {
            applyMacroChange(macro, effect, gameDate);
            continue;
        }
    }
}
