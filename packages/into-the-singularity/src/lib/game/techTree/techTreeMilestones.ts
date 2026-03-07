// Tech tree milestone definitions

import type { Company, MacroState } from '../types';
import { TECH_MILESTONES } from './techTreeMilestonesData';

export type TechCategory = 'ai' | 'robotics' | 'energy' | 'biotech' | 'neurotech' | 'quantum' | 'space' | 'economic';

export const TECH_CATEGORIES: TechCategory[] = [
    'ai',
    'robotics',
    'energy',
    'biotech',
    'neurotech',
    'quantum',
    'space',
    'economic'
];

export interface TechEffect {
    type: 'tam_multiply' | 'tam_collapse' | 'unlock_capability' | 'macro_change';
    target?: string;
    factor?: number;
    capability?: string;
    macroField?: string;
    macroValue?: number;
}

export interface TechMilestone {
    id: string;
    name: string;
    category: TechCategory;
    description: string;
    prerequisites: string[];
    minDaysAfterPrereq?: number;
    baseUnlockYear: number;
    variance: number;
    globalProgress: number;
    effects: TechEffect[];
}

export { TECH_MILESTONES };

/**
 * Get milestone by ID
 */
export function getMilestone(id: string): TechMilestone | undefined {
    return TECH_MILESTONES.find(m => m.id === id);
}

/**
 * Get unlock status of a milestone
 */
export function getMilestoneUnlockStatus(
    milestone: TechMilestone,
    company: Company,
    macro: MacroState
): 'unlocked' | 'in_progress' | 'available' | 'locked' {
    const isCompanyUnlocked = company.techState.unlockedMilestones.includes(milestone.id);
    const isGlobalUnlocked = macro.achievedMilestones.includes(milestone.id);

    if (isCompanyUnlocked || isGlobalUnlocked) {
        return 'unlocked';
    }

    const companyProgress = company.techState.milestoneProgress.get(milestone.id) || 0;
    const globalProgress = milestone.globalProgress;
    const hasProgress = companyProgress > 0 || globalProgress > 0;

    if (hasProgress) {
        return 'in_progress';
    }

    // Check if prerequisites are met
    const prereqsMet = milestone.prerequisites.every(
        p => company.techState.unlockedMilestones.includes(p) || macro.achievedMilestones.includes(p)
    );

    if (prereqsMet) {
        return 'available';
    }

    return 'locked';
}

/**
 * Get combined progress for a milestone (company + global)
 */
export function getMilestoneProgress(milestone: TechMilestone, company: Company, macro: MacroState): number {
    const isCompanyUnlocked = company.techState.unlockedMilestones.includes(milestone.id);
    const isGlobalUnlocked = macro.achievedMilestones.includes(milestone.id);

    if (isCompanyUnlocked || isGlobalUnlocked) {
        return 100;
    }

    const companyProgress = company.techState.milestoneProgress.get(milestone.id) || 0;
    const globalProgress = milestone.globalProgress;

    // Return the higher of the two
    return Math.max(companyProgress, globalProgress);
}

/**
 * Get milestones grouped by category
 */
export function getMilestonesByCategory(): Map<TechCategory, TechMilestone[]> {
    const map = new Map<TechCategory, TechMilestone[]>();

    for (const milestone of TECH_MILESTONES) {
        if (!map.has(milestone.category)) {
            map.set(milestone.category, []);
        }
        map.get(milestone.category)!.push(milestone);
    }

    return map;
}
