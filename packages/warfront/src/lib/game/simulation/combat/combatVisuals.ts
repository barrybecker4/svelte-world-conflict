import { STRUCTURE_TYPES, type StructureTypeId } from '$lib/game/constants/structureTypes';
import { UNIT_TYPES, type UnitTypeId } from '$lib/game/constants/unitTypes';
import type { ProjectileStyle, TracerStyle } from '$lib/game/entities/gameTypes';

/** Local muzzle offset in world units (+x is art forward). Rotated by heading in combat. */
export interface MuzzleOffset {
    x: number;
    y: number;
}

/**
 * Distance from entity center to barrel tip in body-local space.
 * Calibrated to authored sprites (static/art) using spriteWorldScale(radius, texW, 2.55).
 */
export function muzzleOffsetLocal(type: UnitTypeId | StructureTypeId): MuzzleOffset {
    switch (type) {
        case 'tank':
            return { x: 12.5, y: -0.7 };
        case 'heavyTank':
            return { x: 16.0, y: -2.2 };
        case 'scout':
            return { x: 8.5, y: 0 };
        case 'plasmaEngine':
            return { x: 20, y: 0 };
        case 'infernalHowitzer':
            return { x: 16, y: -5 };
        case 'stormColossus':
            return { x: 12, y: -2 };
        case 'mobileArtillery':
            return { x: 14, y: -4 };
        case 'rocketTruck':
            return { x: 10, y: 0 };
        case 'tower': {
            // Barrel tip ~0.75 of visual half-extent; sit just past the tip.
            const r = STRUCTURE_TYPES.tower.radius;
            return { x: r * 0.95, y: r * 0.08 };
        }
        case 'heavyTower': {
            const r = STRUCTURE_TYPES.heavyTower.radius;
            return { x: r * 1.05, y: r * 0.1 };
        }
        case 'artillery': {
            const r = STRUCTURE_TYPES.artillery.radius;
            return { x: r * 1.15, y: -r * 0.15 };
        }
        case 'heavyArtillery': {
            const r = STRUCTURE_TYPES.heavyArtillery.radius;
            return { x: r * 1.2, y: -r * 0.12 };
        }
        case 'hq':
            return { x: STRUCTURE_TYPES.hq.radius * 0.55, y: 0 };
        default:
            return { x: 0, y: 0 };
    }
}

/** @deprecated Prefer muzzleOffsetLocal; kept for tests that assert scalar length. */
export function muzzleLengthWorld(type: UnitTypeId | StructureTypeId): number {
    const m = muzzleOffsetLocal(type);
    return Math.hypot(m.x, m.y);
}

/** Rotate a body-local muzzle offset into world space. */
export function muzzleWorldPosition(
    x: number,
    y: number,
    heading: number,
    type: UnitTypeId | StructureTypeId
): { x: number; y: number } {
    const m = muzzleOffsetLocal(type);
    if (m.x === 0 && m.y === 0) return { x, y };
    const c = Math.cos(heading);
    const s = Math.sin(heading);
    return {
        x: x + c * m.x - s * m.y,
        y: y + s * m.x + c * m.y
    };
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
