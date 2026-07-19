import type { ResearchProjectId } from '$lib/game/constants/researchProjects';

export type StructureTypeId =
    | 'hq'
    | 'factory'
    | 'powerPlant'
    | 'extractor'
    | 'tower'
    | 'artillery'
    | 'researchPlant'
    | 'heavyTower'
    | 'heavyArtillery';

export interface StructureTypeDef {
    id: StructureTypeId;
    name: string;
    massCost: number;
    energyCost: number;
    buildTimeSec: number;
    maxHp: number;
    /** Footprint radius (approx; occupies grid cells within it). */
    radius: number;
    visionRange: number;
    /** Income per second when complete. */
    massIncome: number;
    energyIncome: number;
    /** Added resource storage when complete. */
    massStorage: number;
    energyStorage: number;
    /** Combat (towers/artillery). */
    weapon: 'none' | 'direct' | 'arc';
    weaponRange: number;
    weaponDamage: number;
    fireIntervalSec: number;
    aoe: number;
    projectileSpeed: number;
    /** Energy drained per second while active (research plants, towers idle cost 0). */
    energyUpkeep: number;
    /** Must be placed on a mine. */
    requiresMine: boolean;
    /** Can produce units (hq produces engineers only). */
    isFactory: boolean;
    /** Research points contributed per second (research plants). */
    researchRate: number;
    requiresResearch: ResearchProjectId | null;
    /** Only one per player, cannot be rebuilt. */
    unique: boolean;
}

const def = (d: StructureTypeDef) => d;

export const STRUCTURE_TYPES: Record<StructureTypeId, StructureTypeDef> = {
    hq: def({
        id: 'hq',
        name: 'Command Nexus',
        massCost: 0,
        energyCost: 0,
        buildTimeSec: 0,
        maxHp: 3000,
        radius: 34,
        visionRange: 320,
        massIncome: 1.5,
        energyIncome: 12,
        massStorage: 600,
        energyStorage: 2000,
        weapon: 'direct',
        weaponRange: 210,
        weaponDamage: 20,
        fireIntervalSec: 1,
        aoe: 0,
        projectileSpeed: 0,
        energyUpkeep: 0,
        requiresMine: false,
        isFactory: true,
        researchRate: 0,
        requiresResearch: null,
        unique: true
    }),
    factory: def({
        id: 'factory',
        name: 'Land Factory',
        massCost: 120,
        energyCost: 300,
        buildTimeSec: 18,
        maxHp: 900,
        radius: 26,
        visionRange: 180,
        massIncome: 0,
        energyIncome: 0,
        massStorage: 0,
        energyStorage: 0,
        weapon: 'none',
        weaponRange: 0,
        weaponDamage: 0,
        fireIntervalSec: 0,
        aoe: 0,
        projectileSpeed: 0,
        energyUpkeep: 0,
        requiresMine: false,
        isFactory: true,
        researchRate: 0,
        requiresResearch: null,
        unique: false
    }),
    powerPlant: def({
        id: 'powerPlant',
        name: 'Power Plant',
        massCost: 60,
        energyCost: 80,
        buildTimeSec: 12,
        maxHp: 350,
        radius: 20,
        visionRange: 140,
        massIncome: 0,
        energyIncome: 25,
        massStorage: 0,
        energyStorage: 400,
        weapon: 'none',
        weaponRange: 0,
        weaponDamage: 0,
        fireIntervalSec: 0,
        aoe: 0,
        projectileSpeed: 0,
        energyUpkeep: 0,
        requiresMine: false,
        isFactory: false,
        researchRate: 0,
        requiresResearch: null,
        unique: false
    }),
    extractor: def({
        id: 'extractor',
        name: 'Mass Extractor',
        massCost: 40,
        energyCost: 120,
        buildTimeSec: 10,
        maxHp: 300,
        radius: 16,
        visionRange: 140,
        massIncome: 4,
        energyIncome: 0,
        massStorage: 100,
        energyStorage: 0,
        weapon: 'none',
        weaponRange: 0,
        weaponDamage: 0,
        fireIntervalSec: 0,
        aoe: 0,
        projectileSpeed: 0,
        energyUpkeep: 2,
        requiresMine: true,
        isFactory: false,
        researchRate: 0,
        requiresResearch: null,
        unique: false
    }),
    tower: def({
        id: 'tower',
        name: 'Defense Tower',
        massCost: 80,
        energyCost: 200,
        buildTimeSec: 14,
        maxHp: 500,
        radius: 14,
        visionRange: 240,
        massIncome: 0,
        energyIncome: 0,
        massStorage: 0,
        energyStorage: 0,
        weapon: 'direct',
        weaponRange: 200,
        weaponDamage: 18,
        fireIntervalSec: 0.9,
        aoe: 0,
        projectileSpeed: 0,
        energyUpkeep: 1,
        requiresMine: false,
        isFactory: false,
        researchRate: 0,
        requiresResearch: null,
        unique: false
    }),
    artillery: def({
        id: 'artillery',
        name: 'Artillery Emplacement',
        massCost: 180,
        energyCost: 500,
        buildTimeSec: 28,
        maxHp: 400,
        radius: 18,
        visionRange: 200,
        massIncome: 0,
        energyIncome: 0,
        massStorage: 0,
        energyStorage: 0,
        weapon: 'arc',
        weaponRange: 480,
        weaponDamage: 45,
        fireIntervalSec: 5,
        aoe: 48,
        projectileSpeed: 150,
        energyUpkeep: 3,
        requiresMine: false,
        isFactory: false,
        researchRate: 0,
        requiresResearch: null,
        unique: false
    }),
    researchPlant: def({
        id: 'researchPlant',
        name: 'Research Plant',
        massCost: 100,
        energyCost: 350,
        buildTimeSec: 20,
        maxHp: 400,
        radius: 20,
        visionRange: 140,
        massIncome: 0,
        energyIncome: 0,
        massStorage: 0,
        energyStorage: 0,
        weapon: 'none',
        weaponRange: 0,
        weaponDamage: 0,
        fireIntervalSec: 0,
        aoe: 0,
        projectileSpeed: 0,
        energyUpkeep: 8,
        requiresMine: false,
        isFactory: false,
        researchRate: 1,
        requiresResearch: null,
        unique: false
    }),
    heavyTower: def({
        id: 'heavyTower',
        name: 'Heavy Tower',
        massCost: 200,
        energyCost: 550,
        buildTimeSec: 24,
        maxHp: 1100,
        radius: 17,
        visionRange: 280,
        massIncome: 0,
        energyIncome: 0,
        massStorage: 0,
        energyStorage: 0,
        weapon: 'direct',
        weaponRange: 260,
        weaponDamage: 42,
        fireIntervalSec: 1.1,
        aoe: 0,
        projectileSpeed: 0,
        energyUpkeep: 2,
        requiresMine: false,
        isFactory: false,
        researchRate: 0,
        requiresResearch: 'advancedDefense',
        unique: false
    }),
    heavyArtillery: def({
        id: 'heavyArtillery',
        name: 'Heavy Artillery',
        massCost: 420,
        energyCost: 1200,
        buildTimeSec: 45,
        maxHp: 600,
        radius: 22,
        visionRange: 220,
        massIncome: 0,
        energyIncome: 0,
        massStorage: 0,
        energyStorage: 0,
        weapon: 'arc',
        weaponRange: 900,
        weaponDamage: 80,
        fireIntervalSec: 8,
        aoe: 64,
        projectileSpeed: 180,
        energyUpkeep: 6,
        requiresMine: false,
        isFactory: false,
        researchRate: 0,
        requiresResearch: 'advancedArtillery',
        unique: false
    })
};

export const STRUCTURE_TYPE_IDS = Object.keys(STRUCTURE_TYPES) as StructureTypeId[];

/** Defense structures whose sprite includes a barrel that should track targets. */
export function structureHasAimingTurret(type: StructureTypeId): boolean {
    return type === 'tower' || type === 'heavyTower' || type === 'artillery' || type === 'heavyArtillery';
}

/** Structures a player can place via the build palette (HQ excluded). */
export const BUILDABLE_STRUCTURES: StructureTypeId[] = [
    'extractor',
    'powerPlant',
    'factory',
    'tower',
    'artillery',
    'researchPlant',
    'heavyTower',
    'heavyArtillery'
];
