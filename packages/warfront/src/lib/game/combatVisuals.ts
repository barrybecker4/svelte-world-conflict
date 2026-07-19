import { STRUCTURE_TYPES, type StructureTypeId } from '$lib/game/constants/structureTypes';
import type { UnitTypeId } from '$lib/game/constants/unitTypes';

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
        case 'behemoth':
            return 18;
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
