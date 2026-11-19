import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { UNIT_TYPES, type UnitTypeId } from '#lib/game/constants/unitTypes.js';
import { STRUCTURE_TYPES, type StructureTypeId } from '#lib/game/constants/structureTypes.js';
import {
    muzzleWorldPositions,
    projectileStyleFor,
    tracerStyleFor
} from '#lib/game/simulation/combat/combatVisuals.js';
import {
    effectiveStructureStats,
    effectiveUnitStats
} from '#lib/game/research/researchEffects.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { applyDamageToStructure, applyDamageToUnit } from '#lib/game/simulation/combat/damage.js';
import { dist, getEntity, isConstructionBegun, nextEntityId } from '#lib/game/simulation/entityHelpers.js';
import type { SpatialHash } from '#lib/game/simulation/spatialHash.js';
import { isUnit } from '#lib/game/simulation/spatialHash.js';
import { areAllied } from '#lib/game/teams/teams.js';

const TRACER_TICKS = 2;
const LASER_TRACER_TICKS = 3;
const LIGHTNING_TRACER_TICKS = 4;

interface WeaponProfile {
    weapon: 'direct' | 'arc';
    range: number;
    damage: number;
    fireIntervalSec: number;
    aoe: number;
    projectileSpeed: number;
}

function unlockedFor(state: WarfrontState, owner: number): readonly string[] {
    return state.research[owner]?.unlocked ?? [];
}

function weaponFrom(
    weapon: 'direct' | 'arc' | 'none',
    stats: { weaponRange: number; weaponDamage: number; fireIntervalSec: number },
    aoe: number,
    projectileSpeed: number
): WeaponProfile | null {
    if (weapon === 'none') return null;
    return {
        weapon,
        range: stats.weaponRange,
        damage: stats.weaponDamage,
        fireIntervalSec: stats.fireIntervalSec,
        aoe,
        projectileSpeed
    };
}

export function unitWeapon(state: WarfrontState, unit: UnitState): WeaponProfile | null {
    const def = UNIT_TYPES[unit.type];
    return weaponFrom(
        def.weapon,
        effectiveUnitStats(unit.type, unlockedFor(state, unit.owner)),
        def.aoe,
        def.projectileSpeed
    );
}

export function structureWeapon(state: WarfrontState, structure: StructureState): WeaponProfile | null {
    const def = STRUCTURE_TYPES[structure.type];
    return weaponFrom(
        def.weapon,
        effectiveStructureStats(structure.type, unlockedFor(state, structure.owner)),
        def.aoe,
        def.projectileSpeed
    );
}

/** Find an enemy within range; deterministic (nearest, id tie-break). */
export function acquireTarget(
    state: WarfrontState,
    hash: SpatialHash,
    x: number,
    y: number,
    owner: number,
    range: number
): string | null {
    // Spatial hash is built once per tick; skip entities already destroyed earlier
    // in this tick so focus-fire / HQ elimination cascades cannot hand out corpses.
    let bestId: string | null = null;
    let bestD2 = Infinity;
    hash.forEachInRadius(x, y, range, (entity, d2) => {
        if (areAllied(state, entity.owner, owner)) return;
        if (!getEntity(state, entity.id)) return;
        // Queued blueprints (not yet under construction) are not valid combat targets.
        if (!isUnit(entity) && !isConstructionBegun(entity)) return;
        if (d2 < bestD2 || (d2 === bestD2 && bestId !== null && entity.id < bestId)) {
            bestD2 = d2;
            bestId = entity.id;
        }
    });
    return bestId;
}

/**
 * Fire at a target already known to be in range.
 * Direct fire: instant damage plus a tracer for the renderer.
 * Arc fire: spawns a simulated shell aimed with target lead; damage on landing.
 */
export function fireAt(
    state: WarfrontState,
    shooter: { x: number; y: number; owner: number; heading: number; type: UnitTypeId | StructureTypeId },
    weapon: WeaponProfile,
    targetId: string,
    cooldownRef: { fireCooldown: number }
): void {
    // Callers decrement fireCooldown once per tick.
    if (cooldownRef.fireCooldown > 0) return;
    const target = getEntity(state, targetId);
    if (!target) return;

    cooldownRef.fireCooldown = weapon.fireIntervalSec;

    if (weapon.weapon === 'direct') {
        const muzzles = muzzleWorldPositions(shooter.x, shooter.y, shooter.heading, shooter.type);
        const style = tracerStyleFor(shooter.type);
        const ticks =
            style === 'lightning' ? LIGHTNING_TRACER_TICKS : style === 'laser' ? LASER_TRACER_TICKS : TRACER_TICKS;
        for (const muzzle of muzzles) {
            state.tracers.push({
                id: nextEntityId(state, 't'),
                fromX: muzzle.x,
                fromY: muzzle.y,
                toX: target.x,
                toY: target.y,
                ticksRemaining: ticks,
                style
            });
        }
        // Total salvo damage stays weapon.damage; multi-barrel is visual + simultaneous hits.
        if (isUnit(target)) applyDamageToUnit(state, target, weapon.damage, shooter.owner);
        else applyDamageToStructure(state, target, weapon.damage, shooter.owner);
        return;
    }

    // Arc: lead moving units by their current heading and speed.
    let aimX = target.x;
    let aimY = target.y;
    const muzzles = muzzleWorldPositions(shooter.x, shooter.y, shooter.heading, shooter.type);
    const primary = muzzles[0]!;
    const flightDist = dist(primary.x, primary.y, target.x, target.y);
    const flightSec = flightDist / weapon.projectileSpeed;
    if (isUnit(target) && target.path && target.path.length > 0) {
        const speed = effectiveUnitStats(target.type, unlockedFor(state, target.owner)).speed;
        aimX += Math.cos(target.heading) * speed * flightSec;
        aimY += Math.sin(target.heading) * speed * flightSec;
    }

    const ticksTotal = Math.max(2, Math.round((flightSec * 1000) / WARFRONT_CONSTANTS.TICK_MS));
    const damageEach = weapon.damage / muzzles.length;
    for (const muzzle of muzzles) {
        state.projectiles.push({
            id: nextEntityId(state, 'p'),
            owner: shooter.owner,
            x: muzzle.x,
            y: muzzle.y,
            startX: muzzle.x,
            startY: muzzle.y,
            targetX: aimX,
            targetY: aimY,
            ticksTotal,
            ticksElapsed: 0,
            damage: damageEach,
            aoe: weapon.aoe,
            style: projectileStyleFor(shooter.type)
        });
    }
}
