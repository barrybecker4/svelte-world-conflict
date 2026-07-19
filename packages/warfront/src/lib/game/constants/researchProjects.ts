export type ResearchProjectId =
    | 'heavyVehicles'
    | 'advancedDefense'
    | 'advancedArtillery'
    | 'improvedExtraction'
    | 'efficientPower';

export interface ResearchProjectDef {
    id: ResearchProjectId;
    name: string;
    description: string;
    /** Research points required (research plants produce researchRate points/sec each). */
    cost: number;
    /** Prerequisite project, if any. */
    requires: ResearchProjectId | null;
}

export const RESEARCH_PROJECTS: Record<ResearchProjectId, ResearchProjectDef> = {
    heavyVehicles: {
        id: 'heavyVehicles',
        name: 'Heavy Vehicles',
        description: 'Unlocks the Heavy Tank and Rocket Truck at land factories.',
        cost: 60,
        requires: null
    },
    advancedDefense: {
        id: 'advancedDefense',
        name: 'Advanced Defense',
        description: 'Unlocks the Heavy Tower.',
        cost: 45,
        requires: null
    },
    advancedArtillery: {
        id: 'advancedArtillery',
        name: 'Advanced Artillery',
        description: 'Unlocks Heavy Artillery with extreme range.',
        cost: 90,
        requires: 'advancedDefense'
    },
    improvedExtraction: {
        id: 'improvedExtraction',
        name: 'Improved Extraction',
        description: 'Mass extractors produce 50% more mass.',
        cost: 40,
        requires: null
    },
    efficientPower: {
        id: 'efficientPower',
        name: 'Efficient Power',
        description: 'Power plants produce 50% more energy.',
        cost: 40,
        requires: null
    }
};

export const RESEARCH_PROJECT_IDS = Object.keys(RESEARCH_PROJECTS) as ResearchProjectId[];

export const EXTRACTION_UPGRADE_MULTIPLIER = 1.5;
export const POWER_UPGRADE_MULTIPLIER = 1.5;

function unlockedSet(
    unlocked: ReadonlySet<string> | readonly string[]
): ReadonlySet<string> {
    return unlocked instanceof Set ? unlocked : new Set(unlocked);
}

/** True when the player has unlocked this project. */
export function hasResearch(
    unlocked: ReadonlySet<string> | readonly string[],
    projectId: ResearchProjectId
): boolean {
    return unlockedSet(unlocked).has(projectId);
}

/**
 * True when the project exists, is not already unlocked, and its prerequisite
 * (if any) is unlocked. Used by reduce, AI, economy, and HUD.
 */
export function canResearch(
    unlocked: ReadonlySet<string> | readonly string[],
    projectId: ResearchProjectId
): boolean {
    const project = RESEARCH_PROJECTS[projectId];
    if (!project) return false;
    const set = unlockedSet(unlocked);
    if (set.has(projectId)) return false;
    return project.requires === null || set.has(project.requires);
}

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
