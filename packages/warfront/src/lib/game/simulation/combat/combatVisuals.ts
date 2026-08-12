import { STRUCTURE_TYPES, type StructureTypeId } from '$lib/game/constants/structureTypes';
import { UNIT_TYPES, type UnitTypeId } from '$lib/game/constants/unitTypes';
import type { ProjectileStyle, TracerStyle } from '$lib/game/entities/gameTypes';

/** Local muzzle offset in world units (+x is art forward). Rotated by heading in combat. */
export interface MuzzleOffset {
    x: number;
    y: number;
}

/**
 * Distance from entity center to barrel tip(s) in body-local space.
 * Calibrated to authored sprites (static/art) using spriteWorldScale(radius, texW, 2.55).
 * Multi-barrel units return one offset per barrel (left/right of the forward axis).
 */
export function muzzleOffsetsLocal(type: UnitTypeId | StructureTypeId): MuzzleOffset[] {
    switch (type) {
        case 'tank':
            return [{ x: 12.5, y: -0.7 }];
        case 'heavyTank':
            // Twin parallel barrels on the authored top-down sprite.
            return [
                { x: 16.0, y: -5.2 },
                { x: 16.0, y: 0.8 }
            ];
        case 'scout':
            return [{ x: 8.5, y: 0 }];
        case 'plasmaEngine':
            return [{ x: 20, y: 0 }];
        case 'infernalHowitzer':
            return [{ x: 16, y: -5 }];
        case 'stormColossus':
            return [{ x: 12, y: -2 }];
        case 'mobileArtillery':
            return [{ x: 14, y: -4 }];
        case 'rocketTruck':
            return [{ x: 10, y: 0 }];
        case 'tower':
            // Authored isometric sprite: barrel tip is upper-right of texture center, not +x.
            return [{ x: 11.7, y: -9.5 }];
        case 'heavyTower':
            // Twin parallel barrels (isometric art stacks them in local -y). Separation
            // is exaggerated slightly vs raw pixels so dual tracers read clearly in-game.
            return [
                { x: 18.9, y: -15.8 },
                { x: 18.2, y: -10.2 }
            ];
        case 'artillery':
            return [{ x: 20.1, y: -19.7 }];
        case 'heavyArtillery':
            return [{ x: 21.9, y: -24.0 }];
        case 'hq':
            return [{ x: STRUCTURE_TYPES.hq.radius * 0.55, y: 0 }];
        default:
            return [{ x: 0, y: 0 }];
    }
}

/** Primary (first) muzzle offset — convenient for single-barrel helpers. */
export function muzzleOffsetLocal(type: UnitTypeId | StructureTypeId): MuzzleOffset {
    return muzzleOffsetsLocal(type)[0]!;
}

/** @deprecated Prefer muzzleOffsetLocal; kept for tests that assert scalar length. */
export function muzzleLengthWorld(type: UnitTypeId | StructureTypeId): number {
    const m = muzzleOffsetLocal(type);
    return Math.hypot(m.x, m.y);
}

function rotateLocalOffset(
    x: number,
    y: number,
    heading: number,
    offset: MuzzleOffset
): { x: number; y: number } {
    if (offset.x === 0 && offset.y === 0) return { x, y };
    const c = Math.cos(heading);
    const s = Math.sin(heading);
    return {
        x: x + c * offset.x - s * offset.y,
        y: y + s * offset.x + c * offset.y
    };
}

/** Rotate a body-local muzzle offset into world space (primary barrel). */
export function muzzleWorldPosition(
    x: number,
    y: number,
    heading: number,
    type: UnitTypeId | StructureTypeId
): { x: number; y: number } {
    return rotateLocalOffset(x, y, heading, muzzleOffsetLocal(type));
}

/** World-space positions for every barrel on this unit/structure. */
export function muzzleWorldPositions(
    x: number,
    y: number,
    heading: number,
    type: UnitTypeId | StructureTypeId
): Array<{ x: number; y: number }> {
    return muzzleOffsetsLocal(type).map(offset => rotateLocalOffset(x, y, heading, offset));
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

/** Sanity: combat units/structures with weapons should have a non-zero muzzle. */
export function hasWeaponMuzzle(type: UnitTypeId | StructureTypeId): boolean {
    if (type in UNIT_TYPES) {
        return UNIT_TYPES[type as UnitTypeId].weapon !== 'none';
    }
    if (type in STRUCTURE_TYPES) {
        return STRUCTURE_TYPES[type as StructureTypeId].weapon !== 'none';
    }
    return false;
}
