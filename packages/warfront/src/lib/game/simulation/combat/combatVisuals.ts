import { STRUCTURE_TYPES, type StructureTypeId } from '$lib/game/constants/structureTypes';
import type { UnitTypeId } from '$lib/game/constants/unitTypes';
import type { ProjectileStyle, TracerStyle } from '$lib/game/entities/gameTypes';

/**
 * World-unit distance from entity center to barrel tip along heading (+x in art).
 * Keep in sync with barrel endpoints in renderer/art.ts.
 */
export function muzzleLengthWorld(type: UnitTypeId | StructureTypeId): number {
    switch (type) {
        case 'tank':
            return 12.2;
        case 'heavyTank':
            return 14;
        case 'plasmaEngine':
            return 22;
        case 'infernalHowitzer':
            return 14;
        case 'stormColossus':
            return 10;
        case 'scout':
            return 8;
        case 'tower':
            return STRUCTURE_TYPES.tower.radius * 1.05;
        case 'heavyTower':
            return STRUCTURE_TYPES.heavyTower.radius * 1.15;
        case 'hq':
            return 0;
        default:
            return 0;
    }
}

/** Cosmetic tracer style for direct-fire weapons. */
export function tracerStyleFor(type: UnitTypeId | StructureTypeId): TracerStyle {
    if (type === 'plasmaEngine') return 'laser';
    if (type === 'stormColossus') return 'lightning';
    return 'kinetic';
}

/** Cosmetic projectile style for arc weapons. */
export function projectileStyleFor(type: UnitTypeId | StructureTypeId): ProjectileStyle {
    if (type === 'infernalHowitzer') return 'fireball';
    return 'shell';
}
