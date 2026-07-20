import {
    RESEARCH_PROJECTS,
    type ResearchEffectKind,
    type ResearchProjectId
} from '$lib/game/constants/researchProjects';
import { UNIT_TYPES, type UnitTypeId } from '$lib/game/constants/unitTypes';
import { STRUCTURE_TYPES, type StructureTypeId } from '$lib/game/constants/structureTypes';

/** Combat land units that receive land combat research multipliers (not Engineer / experimentals). */
export const LAND_COMBAT_UNIT_TYPES: ReadonlySet<UnitTypeId> = new Set([
    'scout',
    'tank',
    'mobileArtillery',
    'heavyTank',
    'rocketTruck'
]);

/** Structures that receive structure combat HP / range upgrades. */
export const STRUCTURE_COMBAT_TYPES: ReadonlySet<StructureTypeId> = new Set([
    'hq',
    'tower',
    'artillery',
    'heavyTower',
    'heavyArtillery',
    'shieldGenerator'
]);

function unlockedSet(
    unlocked: ReadonlySet<string> | readonly string[]
): ReadonlySet<string> {
    return unlocked instanceof Set ? unlocked : new Set(unlocked);
}

/** Product of multipliers for unlocked projects with the given effect kind. */
export function researchMultiplier(
    unlocked: ReadonlySet<string> | readonly string[],
    effect: ResearchEffectKind
): number {
    const set = unlockedSet(unlocked);
    let product = 1;
    for (const id of set) {
        const project = RESEARCH_PROJECTS[id as ResearchProjectId];
        if (!project || project.effect !== effect) continue;
        product *= project.multiplier;
    }
    return product;
}

export interface EffectiveUnitCombatStats {
    maxHp: number;
    speed: number;
    visionRange: number;
    weaponRange: number;
    weaponDamage: number;
    fireIntervalSec: number;
    buildPower: number;
}

export function effectiveUnitStats(
    type: UnitTypeId,
    unlocked: ReadonlySet<string> | readonly string[]
): EffectiveUnitCombatStats {
    const def = UNIT_TYPES[type];
    const land = LAND_COMBAT_UNIT_TYPES.has(type);
    const hpMul = land ? researchMultiplier(unlocked, 'landHealth') : 1;
    const dmgMul = land ? researchMultiplier(unlocked, 'landDamage') : 1;
    const rangeMul = land ? researchMultiplier(unlocked, 'landWeaponRange') : 1;
    const rofMul = land ? researchMultiplier(unlocked, 'landRateOfFire') : 1;
    const speedMul = land ? researchMultiplier(unlocked, 'landSpeed') : 1;
    const visionMul = land ? researchMultiplier(unlocked, 'landVision') : 1;
    const buildMul =
        type === 'engineer' ? researchMultiplier(unlocked, 'engineerBuild') : 1;

    return {
        maxHp: def.maxHp * hpMul,
        speed: def.speed * speedMul,
        visionRange: def.visionRange * visionMul,
        weaponRange: def.weaponRange * rangeMul,
        weaponDamage: def.weaponDamage * dmgMul,
        fireIntervalSec: def.fireIntervalSec * rofMul,
        buildPower: def.buildPower * buildMul
    };
}

export interface EffectiveStructureCombatStats {
    maxHp: number;
    weaponRange: number;
    weaponDamage: number;
    fireIntervalSec: number;
    visionRange: number;
}

export function effectiveStructureStats(
    type: StructureTypeId,
    unlocked: ReadonlySet<string> | readonly string[]
): EffectiveStructureCombatStats {
    const def = STRUCTURE_TYPES[type];
    const combat = STRUCTURE_COMBAT_TYPES.has(type);
    const hpMul = combat ? researchMultiplier(unlocked, 'structureHealth') : 1;
    const rangeMul =
        combat && def.weapon !== 'none' ? researchMultiplier(unlocked, 'structureWeaponRange') : 1;

    return {
        maxHp: def.maxHp * hpMul,
        weaponRange: def.weaponRange * rangeMul,
        weaponDamage: def.weaponDamage,
        fireIntervalSec: def.fireIntervalSec,
        visionRange: def.visionRange
    };
}

export function effectiveUnitMaxHp(
    type: UnitTypeId,
    unlocked: ReadonlySet<string> | readonly string[]
): number {
    return effectiveUnitStats(type, unlocked).maxHp;
}

export function effectiveStructureMaxHp(
    type: StructureTypeId,
    unlocked: ReadonlySet<string> | readonly string[]
): number {
    return effectiveStructureStats(type, unlocked).maxHp;
}

/** HP gain to apply when a research project completes (newMax - oldMax). */
export function hpTopUpForUnit(
    type: UnitTypeId,
    unlockedBefore: ReadonlySet<string> | readonly string[],
    unlockedAfter: ReadonlySet<string> | readonly string[]
): number {
    return effectiveUnitMaxHp(type, unlockedAfter) - effectiveUnitMaxHp(type, unlockedBefore);
}

export function hpTopUpForStructure(
    type: StructureTypeId,
    unlockedBefore: ReadonlySet<string> | readonly string[],
    unlockedAfter: ReadonlySet<string> | readonly string[]
): number {
    return (
        effectiveStructureMaxHp(type, unlockedAfter) - effectiveStructureMaxHp(type, unlockedBefore)
    );
}

/** True if completing this project can change max HP for some entity types. */
export function projectAffectsMaxHp(projectId: ResearchProjectId): boolean {
    const effect = RESEARCH_PROJECTS[projectId]?.effect;
    return effect === 'landHealth' || effect === 'structureHealth';
}
