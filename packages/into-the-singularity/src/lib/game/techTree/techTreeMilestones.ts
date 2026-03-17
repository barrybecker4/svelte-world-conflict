// Tech tree milestone definitions

import type { Company, MacroState } from '../types';
import type { Industry } from '../types/core';
import { INDUSTRIES } from '../constants';
import { TECH_MILESTONES } from './techTreeMilestonesData';

const CAPABILITY_LABELS: Record<string, string> = {
    ai_assistants: 'AI assistants',
    ai_workers: 'AI workers',
    ai_managers: 'AI managers',
    ai_executives: 'AI executives'
};

const MACRO_FIELD_LABELS: Record<string, string> = {
    aiProductivityGain: 'AI productivity gains',
    marketSentiment: 'market sentiment',
    bitcoinAdoption: 'Bitcoin adoption',
    singularityReached: 'singularity timeline',
    unemploymentRate: 'unemployment rate',
    energyCostMultiplier: 'energy costs',
    lifeExpectancy: 'life expectancy'
};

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
 * Build ramifications text from milestone effects (capabilities, markets, macro).
 * Returns empty string if no effects; otherwise " Ramifications: ..." for appending to description.
 */
export function getMilestoneRamifications(milestone: TechMilestone): string {
    const effects = milestone.effects;
    if (!effects?.length) return '';
    const parts: string[] = [];
    for (const e of effects) {
        if (e.type === 'unlock_capability' && e.capability) {
            parts.push(`Unlocks: ${CAPABILITY_LABELS[e.capability] ?? e.capability}`);
        } else if (e.type === 'tam_multiply' && e.target) {
            const name = INDUSTRIES[e.target as Industry]?.name ?? e.target;
            parts.push(`Expands addressable market: ${name}`);
        } else if (e.type === 'tam_collapse' && e.target) {
            const name = INDUSTRIES[e.target as Industry]?.name ?? e.target;
            parts.push(`Transforms market: ${name}`);
        } else if (e.type === 'macro_change' && e.macroField) {
            parts.push(`Shifts macro: ${MACRO_FIELD_LABELS[e.macroField] ?? e.macroField}`);
        }
    }
    if (parts.length === 0) return '';
    return ' Ramifications: ' + parts.join('; ') + '.';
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
