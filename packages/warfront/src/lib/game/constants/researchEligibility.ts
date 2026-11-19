import {
    RESEARCH_PROJECTS,
    type ResearchProjectId
} from '#lib/game/constants/researchProjects.js';

/** Normalize unlocked research to a Set for O(1) membership checks. */
export function toUnlockedSet(
    unlocked: ReadonlySet<string> | readonly string[]
): ReadonlySet<string> {
    return unlocked instanceof Set ? unlocked : new Set(unlocked);
}

/** True when prerequisites are satisfied (OR of parents; empty requires = always). */
export function prereqsMet(
    unlocked: ReadonlySet<string> | readonly string[],
    projectId: ResearchProjectId
): boolean {
    const project = RESEARCH_PROJECTS[projectId];
    if (!project) return false;
    if (project.requires.length === 0) return true;
    const set = toUnlockedSet(unlocked);
    return project.requires.some(id => set.has(id));
}

/** True when the player has unlocked this project. */
export function hasResearch(
    unlocked: ReadonlySet<string> | readonly string[],
    projectId: ResearchProjectId
): boolean {
    return toUnlockedSet(unlocked).has(projectId);
}

/**
 * True when the project can be newly started: exists, not unlocked, prereqs met.
 * Used by reduce, AI, and HUD to assign research.
 */
export function canStartResearch(
    unlocked: ReadonlySet<string> | readonly string[],
    projectId: ResearchProjectId
): boolean {
    const project = RESEARCH_PROJECTS[projectId];
    if (!project) return false;
    const set = toUnlockedSet(unlocked);
    if (set.has(projectId)) return false;
    return prereqsMet(set, projectId);
}

/**
 * True when a plant may keep working a project (same gates as canStartResearch:
 * exists, not yet unlocked, prereqs met).
 */
export const canContinueResearch = canStartResearch;

/** Economy research that boosts a structure type's income, if any. */
export function economyUpgradeForStructure(
    type: 'extractor' | 'powerPlant' | string
): ResearchProjectId | null {
    if (type === 'extractor') return 'improvedExtraction';
    if (type === 'powerPlant') return 'efficientPower';
    return null;
}

export function isEconomyUpgradeActive(
    unlocked: ReadonlySet<string> | readonly string[],
    type: string
): boolean {
    const projectId = economyUpgradeForStructure(type);
    if (!projectId) return false;
    return hasResearch(unlocked, projectId);
}

/** Toast copy when a research project finishes. */
export function researchCompleteToast(projectId: ResearchProjectId): { title: string; message: string } {
    const project = RESEARCH_PROJECTS[projectId];
    return {
        title: `${project.name} complete`,
        message: project.description
    };
}
