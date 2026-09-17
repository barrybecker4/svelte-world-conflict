// Tech tree milestone definitions

import type { Company, MacroState } from '../types';
import type { Industry } from '../types/core';
import { INDUSTRIES } from '../constants';
import { TECH_MILESTONES } from './techTreeMilestonesData';
import { prerequisitesMetForCompany, prerequisitesMetForMacro } from './techTreePrerequisites';
import type { TechCategory, TechEffect, TechMilestone } from './techTreeMilestonesTypes';

export type { TechCategory, TechEffect, TechLicenseTier, TechMilestone } from './techTreeMilestonesTypes';
export { TECH_CATEGORIES } from './techTreeMilestonesTypes';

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

export { TECH_MILESTONES };

export function ramificationLineForEffect(e: TechEffect): string | null {
    if (e.type === 'unlock_capability' && e.capability) {
        return `Unlocks: ${CAPABILITY_LABELS[e.capability] ?? e.capability}`;
    }
    if (e.type === 'tam_multiply' && e.target) {
        const name = INDUSTRIES[e.target as Industry]?.name ?? e.target;
        return `Expands addressable market: ${name}`;
    }
    if (e.type === 'tam_collapse' && e.target) {
        const name = INDUSTRIES[e.target as Industry]?.name ?? e.target;
        return `Transforms market: ${name}`;
    }
    if (e.type === 'macro_change' && e.macroField) {
        return `Shifts macro: ${MACRO_FIELD_LABELS[e.macroField] ?? e.macroField}`;
    }
    return null;
}

/**
 * Get milestone by ID
 */
export function getMilestone(id: string): TechMilestone | undefined {
    return TECH_MILESTONES.find(m => m.id === id);
}

/**
 * Build ramifications text from milestone effects (capabilities, markets, macro).
 * Returns empty string if no effects; otherwise "Ramifications: ..." (no leading punctuation).
 */
export function getMilestoneRamifications(milestone: TechMilestone): string {
    const effects = milestone.effects;
    if (!effects?.length) return '';
    const parts: string[] = [];
    for (const e of effects) {
        const line = ramificationLineForEffect(e);
        if (line) parts.push(line);
    }
    if (parts.length === 0) return '';
    return 'Ramifications: ' + parts.join('; ') + '.';
}

/**
 * Append milestone ramifications to a description with a single period between them.
 * Avoids "Mars Ramifications" (missing stop) and "Mars.. Ramifications" (double stop).
 */
export function descriptionWithMilestoneRamifications(description: string, milestone: TechMilestone): string {
    const ramifications = getMilestoneRamifications(milestone);
    if (!ramifications) return description;
    const base = description.trimEnd().replace(/[.。]\s*$/u, '');
    return `${base}. ${ramifications}`;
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
    const companyProgress = company.techState.milestoneProgress.get(milestone.id) || 0;
    // Hide global progress for downstream milestones until global prerequisites are satisfied.
    const globalProgress = prerequisitesMetForMacro(milestone, macro) ? milestone.globalProgress : 0;

    if (isCompanyUnlocked || isGlobalUnlocked) {
        return 'unlocked';
    }

    const hasProgress = companyProgress > 0 || globalProgress > 0;

    if (hasProgress) {
        return 'in_progress';
    }

    if (prerequisitesMetForCompany(milestone, company, macro)) {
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
    // Do not render downstream global progress before global prerequisites are unlocked.
    const globalProgress = prerequisitesMetForMacro(milestone, macro) ? milestone.globalProgress : 0;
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
