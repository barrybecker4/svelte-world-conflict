export type ResearchProjectId =
    | 'landHealth1'
    | 'landHealth2'
    | 'landDamage1'
    | 'landDamage2'
    | 'weaponRange'
    | 'rateOfFire'
    | 'movementSpeed'
    | 'visionRange'
    | 'heavyVehicles'
    | 'plasmaEngine'
    | 'infernalHowitzer'
    | 'stormColossus'
    | 'advancedDefense'
    | 'advancedArtillery'
    | 'structureHealth'
    | 'structureRange'
    | 'shieldGenerator'
    | 'improvedExtraction'
    | 'efficientPower'
    | 'engineerEfficiency';

export type ResearchEffectKind =
    | 'unlock'
    | 'landHealth'
    | 'landDamage'
    | 'landWeaponRange'
    | 'landRateOfFire'
    | 'landSpeed'
    | 'landVision'
    | 'structureHealth'
    | 'structureWeaponRange'
    | 'extraction'
    | 'power'
    | 'engineerBuild';

export interface ResearchProjectDef {
    id: ResearchProjectId;
    name: string;
    description: string;
    /** Research points required (research plants produce researchRate points/sec each). */
    cost: number;
    /** Prerequisite projects — OR semantics (any one unlocked unlocks the child). Empty = root. */
    requires: readonly ResearchProjectId[];
    effect: ResearchEffectKind;
    /** Multiplier contribution when this upgrade is unlocked (1 = no change for unlock-only). */
    multiplier: number;
}

function project(
    partial: Omit<ResearchProjectDef, 'multiplier'> & { multiplier?: number }
): ResearchProjectDef {
    return { multiplier: 1, ...partial };
}

export const RESEARCH_PROJECTS: Record<ResearchProjectId, ResearchProjectDef> = {
    landHealth1: project({
        id: 'landHealth1',
        name: 'Land Health I',
        description:
            'Scout, Tank, Mobile Artillery, Heavy Tank, and Rocket Truck gain +10% max HP. Does not affect Engineers or experimental units.',
        cost: 25,
        requires: [],
        effect: 'landHealth',
        multiplier: 1.1
    }),
    landHealth2: project({
        id: 'landHealth2',
        name: 'Land Health II',
        description:
            'Combat land units gain another +15% max HP (stacks with Land Health I). Does not affect Engineers or experimentals.',
        cost: 40,
        requires: ['landHealth1'],
        effect: 'landHealth',
        multiplier: 1.15
    }),
    landDamage1: project({
        id: 'landDamage1',
        name: 'Land Damage I',
        description:
            'Combat land units deal +10% weapon damage. Does not affect Engineers or experimental units.',
        cost: 25,
        requires: [],
        effect: 'landDamage',
        multiplier: 1.1
    }),
    landDamage2: project({
        id: 'landDamage2',
        name: 'Land Damage II',
        description:
            'Combat land units deal another +15% weapon damage (stacks with Land Damage I). Does not affect experimentals.',
        cost: 40,
        requires: ['landDamage1'],
        effect: 'landDamage',
        multiplier: 1.15
    }),
    weaponRange: project({
        id: 'weaponRange',
        name: 'Weapon Range',
        description:
            'Combat land units gain +15% weapon range. Does not affect Engineers or experimental units.',
        cost: 35,
        requires: ['landDamage1'],
        effect: 'landWeaponRange',
        multiplier: 1.15
    }),
    rateOfFire: project({
        id: 'rateOfFire',
        name: 'Rate of Fire',
        description:
            'Combat land units fire 15% faster (shorter time between shots). Does not affect experimentals.',
        cost: 35,
        requires: ['landDamage1'],
        effect: 'landRateOfFire',
        multiplier: 0.85
    }),
    movementSpeed: project({
        id: 'movementSpeed',
        name: 'Movement Speed',
        description:
            'Combat land units move 15% faster. Does not affect Engineers or experimental units.',
        cost: 30,
        requires: ['landHealth1'],
        effect: 'landSpeed',
        multiplier: 1.15
    }),
    visionRange: project({
        id: 'visionRange',
        name: 'Vision Range',
        description:
            'Combat land units gain +20% vision range (better fog reveal). Does not affect experimentals.',
        cost: 30,
        requires: [],
        effect: 'landVision',
        multiplier: 1.2
    }),
    heavyVehicles: project({
        id: 'heavyVehicles',
        name: 'Heavy Vehicles',
        description:
            'Unlocks Heavy Tank (armored direct-fire) and Rocket Truck (long-range splash) at land factories.',
        cost: 60,
        requires: ['landHealth2', 'landDamage2'],
        effect: 'unlock'
    }),
    plasmaEngine: project({
        id: 'plasmaEngine',
        name: 'Plasma Siege Engine',
        description:
            'Unlocks the Plasma Siege Engine — a long-range laser sniper. Pros: longest range, instant hits. Cons: lowest HP, no splash, energy-hungry.',
        cost: 100,
        requires: ['heavyVehicles'],
        effect: 'unlock'
    }),
    infernalHowitzer: project({
        id: 'infernalHowitzer',
        name: 'Infernal Howitzer',
        description:
            'Unlocks the Infernal Howitzer — a fireball siege unit. Pros: area splash, strong vs clumps. Cons: slow lobbed shells can miss movers, slow rate of fire.',
        cost: 100,
        requires: ['heavyVehicles'],
        effect: 'unlock'
    }),
    stormColossus: project({
        id: 'stormColossus',
        name: 'Storm Colossus',
        description:
            'Unlocks the Storm Colossus — a lightning shock brawler. Pros: highest HP and burst damage. Cons: shortest range, slow reload.',
        cost: 100,
        requires: ['heavyVehicles'],
        effect: 'unlock'
    }),
    advancedDefense: project({
        id: 'advancedDefense',
        name: 'Advanced Defense',
        description: 'Unlocks the Heavy Tower — a tougher, harder-hitting defensive turret for engineers to build.',
        cost: 45,
        requires: ['landHealth1', 'visionRange'],
        effect: 'unlock'
    }),
    advancedArtillery: project({
        id: 'advancedArtillery',
        name: 'Advanced Artillery',
        description:
            'Unlocks Heavy Artillery — a stationary emplacement with extreme range and splash for base defense.',
        cost: 90,
        requires: ['advancedDefense'],
        effect: 'unlock'
    }),
    structureHealth: project({
        id: 'structureHealth',
        name: 'Structure Health',
        description:
            'Combat structures (HQ, towers, artillery) and Shield Generators gain +20% max HP.',
        cost: 40,
        requires: ['advancedDefense'],
        effect: 'structureHealth',
        multiplier: 1.2
    }),
    structureRange: project({
        id: 'structureRange',
        name: 'Structure Range',
        description: 'Combat structures with weapons gain +15% weapon range.',
        cost: 40,
        requires: ['advancedDefense'],
        effect: 'structureWeaponRange',
        multiplier: 1.15
    }),
    shieldGenerator: project({
        id: 'shieldGenerator',
        name: 'Shield Generator',
        description:
            'Unlocks the Shield Generator — projects a shared damage-absorb pool for nearby friendlies.',
        cost: 80,
        requires: ['structureHealth'],
        effect: 'unlock'
    }),
    improvedExtraction: project({
        id: 'improvedExtraction',
        name: 'Improved Extraction',
        description: 'All Mass Extractors produce 50% more mass income permanently.',
        cost: 40,
        requires: [],
        effect: 'extraction',
        multiplier: 1.5
    }),
    efficientPower: project({
        id: 'efficientPower',
        name: 'Efficient Power',
        description: 'All Power Plants produce 50% more energy income permanently.',
        cost: 40,
        requires: [],
        effect: 'power',
        multiplier: 1.5
    }),
    engineerEfficiency: project({
        id: 'engineerEfficiency',
        name: 'Engineer Efficiency',
        description: 'Engineers contribute 25% more build power — blueprints and assists finish faster.',
        cost: 45,
        requires: ['improvedExtraction', 'efficientPower'],
        effect: 'engineerBuild',
        multiplier: 1.25
    })
};

export const RESEARCH_PROJECT_IDS = Object.keys(RESEARCH_PROJECTS) as ResearchProjectId[];

export const EXTRACTION_UPGRADE_MULTIPLIER = 1.5;
export const POWER_UPGRADE_MULTIPLIER = 1.5;

function unlockedSet(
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
    const set = unlockedSet(unlocked);
    return project.requires.some(id => set.has(id));
}

/** True when the player has unlocked this project. */
export function hasResearch(
    unlocked: ReadonlySet<string> | readonly string[],
    projectId: ResearchProjectId
): boolean {
    return unlockedSet(unlocked).has(projectId);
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
    const set = unlockedSet(unlocked);
    if (set.has(projectId)) return false;
    return prereqsMet(set, projectId);
}

/**
 * True when a plant may keep working a project already in progress.
 * Differs from canStart: already-unlocked is still false; in-progress is fine.
 */
export function canContinueResearch(
    unlocked: ReadonlySet<string> | readonly string[],
    projectId: ResearchProjectId
): boolean {
    const project = RESEARCH_PROJECTS[projectId];
    if (!project) return false;
    const set = unlockedSet(unlocked);
    if (set.has(projectId)) return false;
    return prereqsMet(set, projectId);
}

/** @deprecated Prefer canStartResearch — alias for callers/tests. */
export const canResearch = canStartResearch;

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
