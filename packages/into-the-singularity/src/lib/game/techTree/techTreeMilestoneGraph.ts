import { INDUSTRIES } from '../constants';
import type { Industry } from '../types/core';
import type { TechEffect, TechMilestone } from './techTreeMilestonesTypes';
import { TECH_CATEGORIES } from './techTreeMilestonesTypes';

const CATEGORY_SET = new Set<string>(TECH_CATEGORIES);

/** macro_change targets applied in applyMacroChange (plus singularityReached scheduling). */
export const ALLOWED_MACRO_CHANGE_FIELDS = new Set([
    'aiProductivityGain',
    'marketSentiment',
    'bitcoinAdoption',
    'unemploymentRate',
    'energyCostMultiplier',
    'lifeExpectancy',
    'singularityReached'
]);

const KNOWN_UNLOCK_CAPABILITIES = new Set(['ai_assistants', 'ai_workers', 'ai_managers', 'ai_executives']);

function validateEffect(milestoneId: string, effect: TechEffect): void {
    if (effect.type === 'tam_multiply' || effect.type === 'tam_collapse') {
        if (!effect.target) {
            throw new Error(`Tech milestone "${milestoneId}": ${effect.type} missing target`);
        }
        if (!(effect.target in INDUSTRIES)) {
            throw new Error(`Tech milestone "${milestoneId}": invalid industry target "${effect.target}"`);
        }
    }
    if (effect.type === 'macro_change') {
        if (!effect.macroField) {
            throw new Error(`Tech milestone "${milestoneId}": macro_change missing macroField`);
        }
        if (!ALLOWED_MACRO_CHANGE_FIELDS.has(effect.macroField)) {
            throw new Error(`Tech milestone "${milestoneId}": disallowed macroField "${effect.macroField}"`);
        }
    }
    if (effect.type === 'unlock_capability') {
        if (!effect.capability) {
            throw new Error(`Tech milestone "${milestoneId}": unlock_capability missing capability`);
        }
        if (!KNOWN_UNLOCK_CAPABILITIES.has(effect.capability)) {
            throw new Error(`Tech milestone "${milestoneId}": unknown capability "${effect.capability}"`);
        }
    }
}

/**
 * Validates catalog invariants. Throws on first violation (fast failure).
 */
export function validateTechMilestones(milestones: TechMilestone[]): void {
    const idSet = new Set<string>();
    for (const m of milestones) {
        if (idSet.has(m.id)) {
            throw new Error(`Duplicate tech milestone id: ${m.id}`);
        }
        idSet.add(m.id);
        if (!CATEGORY_SET.has(m.category)) {
            throw new Error(`Tech milestone "${m.id}": invalid category "${m.category}"`);
        }
        for (const p of m.prerequisites) {
            if (p === m.id) {
                throw new Error(`Tech milestone "${m.id}": prerequisite cannot be self`);
            }
        }
        if (m.minDaysAfterPrereq != null && m.prerequisites.length === 0) {
            throw new Error(`Tech milestone "${m.id}": minDaysAfterPrereq set but no prerequisites`);
        }
        for (const e of m.effects) {
            validateEffect(m.id, e);
        }
    }
    for (const m of milestones) {
        for (const p of m.prerequisites) {
            if (!idSet.has(p)) {
                throw new Error(`Tech milestone "${m.id}": unknown prerequisite "${p}"`);
            }
        }
    }
}

export function isValidIndustryTarget(target: string): target is Industry {
    return target in INDUSTRIES;
}
