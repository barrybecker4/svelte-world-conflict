import type { ResearchProjectId } from '$lib/game/constants/researchProjects';

export type UnitTypeId =
    | 'engineer'
    | 'scout'
    | 'tank'
    | 'mobileArtillery'
    | 'heavyTank'
    | 'rocketTruck'
    | 'behemoth';

export type WeaponKind = 'none' | 'direct' | 'arc';

export interface UnitTypeDef {
    id: UnitTypeId;
    name: string;
    /** Mass/energy total cost; drained over buildTime seconds. */
    massCost: number;
    energyCost: number;
    /** Seconds at full (unstalled) build rate. */
    buildTimeSec: number;
    maxHp: number;
    /** World units per second. */
    speed: number;
    /** Collision/render radius. */
    radius: number;
    visionRange: number;
    weapon: WeaponKind;
    weaponRange: number;
    weaponDamage: number;
    /** Seconds between shots. */
    fireIntervalSec: number;
    /** Arc weapons: area-of-effect radius. */
    aoe: number;
    /** Arc weapons: projectile flight speed (world units/sec). */
    projectileSpeed: number;
    /** Engineer: build power (progress contribution multiplier). */
    buildPower: number;
    /** Requires this research project to be unlocked (null = always available). */
    requiresResearch: ResearchProjectId | null;
}

type UnitOverrides = Pick<
    UnitTypeDef,
    'id' | 'name' | 'massCost' | 'energyCost' | 'buildTimeSec' | 'maxHp' | 'speed' | 'radius' | 'visionRange'
> &
    Partial<Omit<UnitTypeDef, 'id' | 'name' | 'massCost' | 'energyCost' | 'buildTimeSec' | 'maxHp' | 'speed' | 'radius' | 'visionRange'>>;

function unit(partial: UnitOverrides): UnitTypeDef {
    return {
        weapon: 'none',
        weaponRange: 0,
        weaponDamage: 0,
        fireIntervalSec: 0,
        aoe: 0,
        projectileSpeed: 0,
        buildPower: 0,
        requiresResearch: null,
        ...partial
    };
}

export const UNIT_TYPES: Record<UnitTypeId, UnitTypeDef> = {
    engineer: unit({
        id: 'engineer',
        name: 'Engineer',
        massCost: 30,
        energyCost: 80,
        buildTimeSec: 8,
        maxHp: 60,
        speed: 55,
        radius: 9,
        visionRange: 180,
        buildPower: 1
    }),
    scout: unit({
        id: 'scout',
        name: 'Scout',
        massCost: 15,
        energyCost: 40,
        buildTimeSec: 4,
        maxHp: 35,
        speed: 110,
        radius: 7,
        visionRange: 340,
        weapon: 'direct',
        weaponRange: 90,
        weaponDamage: 4,
        fireIntervalSec: 0.7
    }),
    tank: unit({
        id: 'tank',
        name: 'Tank',
        massCost: 45,
        energyCost: 120,
        buildTimeSec: 10,
        maxHp: 160,
        speed: 60,
        radius: 11,
        visionRange: 200,
        weapon: 'direct',
        weaponRange: 130,
        weaponDamage: 14,
        fireIntervalSec: 1.1
    }),
    mobileArtillery: unit({
        id: 'mobileArtillery',
        name: 'Mobile Artillery',
        massCost: 70,
        energyCost: 200,
        buildTimeSec: 15,
        maxHp: 70,
        speed: 42,
        radius: 11,
        visionRange: 160,
        weapon: 'arc',
        weaponRange: 320,
        weaponDamage: 30,
        fireIntervalSec: 4,
        aoe: 40,
        projectileSpeed: 130
    }),
    heavyTank: unit({
        id: 'heavyTank',
        name: 'Heavy Tank',
        massCost: 110,
        energyCost: 300,
        buildTimeSec: 20,
        maxHp: 420,
        speed: 46,
        radius: 14,
        visionRange: 210,
        weapon: 'direct',
        weaponRange: 150,
        weaponDamage: 34,
        fireIntervalSec: 1.4,
        requiresResearch: 'heavyVehicles'
    }),
    rocketTruck: unit({
        id: 'rocketTruck',
        name: 'Rocket Truck',
        massCost: 130,
        energyCost: 380,
        buildTimeSec: 22,
        maxHp: 90,
        speed: 50,
        radius: 12,
        visionRange: 180,
        weapon: 'arc',
        weaponRange: 380,
        weaponDamage: 22,
        fireIntervalSec: 2.2,
        aoe: 55,
        projectileSpeed: 170,
        requiresResearch: 'heavyVehicles'
    }),
    behemoth: unit({
        id: 'behemoth',
        name: 'Behemoth',
        massCost: 450,
        energyCost: 1400,
        buildTimeSec: 55,
        maxHp: 2200,
        speed: 28,
        radius: 22,
        visionRange: 240,
        weapon: 'direct',
        weaponRange: 200,
        weaponDamage: 95,
        fireIntervalSec: 2.2,
        requiresResearch: 'behemoth'
    })
};
