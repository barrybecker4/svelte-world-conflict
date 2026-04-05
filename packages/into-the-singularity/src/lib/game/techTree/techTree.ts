// Tech tree structure and R&D application

import type { Company, MacroState } from '../types';
import { TECH_MILESTONES } from './techTreeMilestones';
import { RD_BASE_COST_PER_PERCENT, FIRST_MOVER_BONUS } from '../constants/gameConstants';
import type { TechMilestone } from './techTreeMilestonesTypes';
import {
    computeProgressDelta,
    computeTargetProgress,
    daysSinceLatestPrereq,
    getOrSampleEffectiveUnlockYear
} from './techProgress';
import { prerequisitesMetForCompany, prerequisitesMetForMacro } from './techTreePrerequisites';
import { applyTechMilestoneEffects } from './techTreeEffects';

export type { TechCategory, TechEffect, TechMilestone } from './techTreeMilestones';
export {
    TECH_MILESTONES,
    TECH_CATEGORIES,
    getMilestone,
    getMilestoneRamifications,
    ramificationLineForEffect,
    getMilestoneUnlockStatus,
    getMilestoneProgress,
    getMilestonesByCategory
} from './techTreeMilestones';
export { calculateTechTreeLayout } from './techTreeLayout';
export { applyTechMilestoneEffects, applyTamMultiply, applyTamCollapse, applyMacroChange } from './techTreeEffects';

function canAchieveMilestoneNow(milestone: TechMilestone, macro: MacroState, gameDate: Date): boolean {
    if (milestone.globalProgress < 100) return false;
    if (milestone.minDaysAfterPrereq == null || milestone.prerequisites.length === 0) {
        return true;
    }
    const daysSince = daysSinceLatestPrereq(milestone, macro, gameDate);
    if (daysSince === null) return false;
    return daysSince >= milestone.minDaysAfterPrereq;
}

function tryAchieveMilestone(macro: MacroState, milestone: TechMilestone, gameDate: Date): void {
    if (!canAchieveMilestoneNow(milestone, macro, gameDate)) return;

    macro.achievedMilestones.push(milestone.id);
    if (!macro.achievedMilestoneDates) macro.achievedMilestoneDates = {};
    macro.achievedMilestoneDates[milestone.id] = gameDate.toISOString();
    applyTechMilestoneEffects(macro, milestone, gameDate);
}

function rdProgressIncrement(rdSpend: number, rdEfficiency: number): number {
    return (rdSpend / RD_BASE_COST_PER_PERCENT) * rdEfficiency;
}

function tryGrantFirstMoverUnlock(
    company: Company,
    milestone: TechMilestone,
    targetMilestone: string,
    newProgress: number
): void {
    if (
        newProgress < 100 ||
        milestone.globalProgress >= 100 ||
        company.techState.unlockedMilestones.includes(targetMilestone)
    ) {
        return;
    }
    company.techState.unlockedMilestones.push(targetMilestone);
    company.techState.firstMoverBonuses.set(targetMilestone, FIRST_MOVER_BONUS);
}

/**
 * Apply R&D investment to a tech milestone
 */
export function applyRDInvestment(company: Company, rdSpend: number, targetMilestone: string, macro: MacroState): void {
    const milestone = TECH_MILESTONES.find(m => m.id === targetMilestone);
    if (!milestone) {
        throw new Error(`applyRDInvestment: unknown milestone id "${targetMilestone}"`);
    }

    if (!prerequisitesMetForCompany(milestone, company, macro)) return;

    const progressIncrement = rdProgressIncrement(rdSpend, company.techState.rdEfficiency);
    const currentProgress = company.techState.milestoneProgress.get(targetMilestone) || 0;
    const newProgress = Math.min(100, currentProgress + progressIncrement);
    company.techState.milestoneProgress.set(targetMilestone, newProgress);

    tryGrantFirstMoverUnlock(company, milestone, targetMilestone, newProgress);
    company.techState.cumulativeRDSpend += rdSpend;
}

function stepGlobalMilestoneProgress(
    milestone: TechMilestone,
    macro: MacroState,
    gameYear: number,
    gameDate: Date
): void {
    const effectiveUnlockYear = getOrSampleEffectiveUnlockYear(macro, milestone);
    const targetProgress = computeTargetProgress(gameYear, effectiveUnlockYear);
    const progressDelta = computeProgressDelta(milestone, macro, targetProgress, gameDate);
    milestone.globalProgress = Math.max(0, Math.min(100, milestone.globalProgress + progressDelta));

    if (milestone.globalProgress >= 100) {
        if (!canAchieveMilestoneNow(milestone, macro, gameDate)) {
            milestone.globalProgress = 100;
            return;
        }
        tryAchieveMilestone(macro, milestone, gameDate);
    }
}

/**
 * Advance global tech progress
 * Called daily in simulation
 */
export function advanceGlobalTech(
    macro: MacroState,
    gameDate: Date,
    milestoneCatalog: readonly TechMilestone[] = TECH_MILESTONES
): void {
    const gameYear = gameDate.getFullYear();

    for (const milestone of milestoneCatalog) {
        if (macro.achievedMilestones.includes(milestone.id)) continue;
        if (!prerequisitesMetForMacro(milestone, macro)) continue;
        stepGlobalMilestoneProgress(milestone, macro, gameYear, gameDate);
    }
}
