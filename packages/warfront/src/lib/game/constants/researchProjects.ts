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
