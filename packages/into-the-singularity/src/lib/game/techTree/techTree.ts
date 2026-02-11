// Tech tree structure and R&D application

import type { Company, MacroState } from '../types';
import { TECH_MILESTONES } from './techTreeMilestones';
import { RD_BASE_COST_PER_PERCENT, FIRST_MOVER_BONUS } from '../constants/gameConstants';
export type { TechCategory, TechEffect, TechMilestone } from './techTreeMilestones';
export { TECH_MILESTONES, TECH_CATEGORIES, getMilestone, getMilestoneUnlockStatus, getMilestoneProgress, getMilestonesByCategory } from './techTreeMilestones';
export { calculateTechTreeLayout } from './techTreeLayout';

/**
 * Apply R&D investment to a tech milestone
 */
export function applyRDInvestment(
    company: Company,
    rdSpend: number,
    targetMilestone: string,
    macro: MacroState
): void {
    const milestone = TECH_MILESTONES.find(m => m.id === targetMilestone);
    if (!milestone) return;

    // Check prerequisites
    const prereqsMet = milestone.prerequisites.every(
        p => company.techState.unlockedMilestones.includes(p) ||
             macro.achievedMilestones.includes(p)
    );
    if (!prereqsMet) return;

    // Calculate progress: $10M = 1% progress
    const progressIncrement = (rdSpend / RD_BASE_COST_PER_PERCENT) * company.techState.rdEfficiency;

    const currentProgress = company.techState.milestoneProgress.get(targetMilestone) || 0;
    const newProgress = Math.min(100, currentProgress + progressIncrement);
    company.techState.milestoneProgress.set(targetMilestone, newProgress);

    // First mover bonus if unlocked before global
    if (newProgress >= 100 && milestone.globalProgress < 100) {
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

        const prereqsMet = milestone.prerequisites.every(
            p => macro.achievedMilestones.includes(p)
        );
        if (!prereqsMet) continue;

        // Progress toward expected year
        const yearsUntilExpected = milestone.baseUnlockYear - gameYear;
        const targetProgress = Math.max(0, Math.min(100, 100 - (yearsUntilExpected * 20)));

        const randomAdjustment = (Math.random() - 0.5) * 5;
        const baseDelta = (targetProgress - milestone.globalProgress) * 0.01 + randomAdjustment;
        const categoryMultiplier = macro.techProgressMultiplier?.[milestone.category] ?? 1.0;
        const progressDelta = baseDelta * categoryMultiplier;

        milestone.globalProgress = Math.max(0, Math.min(100,
            milestone.globalProgress + progressDelta
        ));

        if (milestone.globalProgress >= 100) {
            macro.achievedMilestones.push(milestone.id);
            // Apply global effects (will be implemented in Phase 5)
        }
    }
}
