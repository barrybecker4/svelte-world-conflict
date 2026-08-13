import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import { effectiveUnitStats } from '$lib/game/research/researchEffects';
import type { UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import {
    clampToArena,
    findNearestPassable,
    isWorldPassable,
    isWorldWater
} from '$lib/game/maps/grid';
import { findPath } from '$lib/game/simulation/map/pathfinding';
import type { SpatialHash } from '$lib/game/simulation/spatialHash';
import { isUnit } from '$lib/game/simulation/spatialHash';
import { dist } from '$lib/game/simulation/entityHelpers';

const C = WARFRONT_CONSTANTS;

/** Assign a fresh path toward (x, y), or clear movement when pathing fails. */
export function setUnitDestination(state: WarfrontState, unit: UnitState, x: number, y: number): void {
    const target = clampToArena(state.arena, x, y);
    const canCrossWater = UNIT_TYPES[unit.type].canCrossWater;
    const path = findPath(state.arena, unit.x, unit.y, target.x, target.y, canCrossWater);
    unit.path = path;
}

/** Accumulate a separation push away from nearby units inside `radius`. */
function separationPush(
    unit: UnitState,
    hash: SpatialHash,
    radius: number,
    stackedNudge: boolean
): { x: number; y: number } {
    let sepX = 0;
    let sepY = 0;
    hash.forEachInRadius(unit.x, unit.y, radius, (other, d2) => {
        if (!isUnit(other) || other.id === unit.id) return;
        if (d2 === 0) {
            sepX += other.id < unit.id ? 0.5 : -0.5;
            return;
        }
        const d = Math.sqrt(d2);
        if (stackedNudge) {
            const push = (radius - d) / radius;
            sepX += ((unit.x - other.x) / d) * push;
            sepY += ((unit.y - other.y) / d) * push;
        } else {
            sepX += (unit.x - other.x) / d;
            sepY += (unit.y - other.y) / d;
        }
    });
    return { x: sepX, y: sepY };
}

/**
 * Advance a moving unit one tick along its path with separation steering.
 * Returns true when the current path is finished.
 */
export function stepUnitMovement(state: WarfrontState, unit: UnitState, hash: SpatialHash, dtSec: number): boolean {
    if (!unit.path || unit.path.length === 0) return true;

    const def = UNIT_TYPES[unit.type];
    const canCrossWater = def.canCrossWater;
    let speed =
        effectiveUnitStats(unit.type, state.research[unit.owner]?.unlocked ?? []).speed * dtSec;
    if (isWorldWater(state.arena, unit.x, unit.y)) {
        speed *= C.WATER_SPEED_FACTOR;
    }
    let waypoint = unit.path[0]!;
    let dToWaypoint = dist(unit.x, unit.y, waypoint.x, waypoint.y);

    const isFinal = unit.path.length === 1;
    const reachDist = isFinal ? C.ARRIVAL_BASE_DIST : C.WAYPOINT_REACHED_DIST;
    if (dToWaypoint <= reachDist) {
        unit.path.shift();
        if (unit.path.length === 0) {
            unit.path = null;
            return true;
        }
        waypoint = unit.path[0]!;
        dToWaypoint = dist(unit.x, unit.y, waypoint.x, waypoint.y);
    }

    let dirX = dToWaypoint > 0 ? (waypoint.x - unit.x) / dToWaypoint : 0;
    let dirY = dToWaypoint > 0 ? (waypoint.y - unit.y) / dToWaypoint : 0;

    const sep = separationPush(unit, hash, C.SEPARATION_RADIUS, true);
    dirX += sep.x * C.SEPARATION_PUSH * 0.4;
    dirY += sep.y * C.SEPARATION_PUSH * 0.4;
    const mag = Math.sqrt(dirX * dirX + dirY * dirY);
    if (mag > 0) {
        dirX /= mag;
        dirY /= mag;
    }

    const step = Math.min(speed, dToWaypoint);
    let nx = unit.x + dirX * step;
    let ny = unit.y + dirY * step;

    // Never steer into impassable terrain; fall back to axis-projected moves.
    if (!isWorldPassable(state.arena, nx, ny, canCrossWater)) {
        if (isWorldPassable(state.arena, unit.x + dirX * step, unit.y, canCrossWater)) {
            nx = unit.x + dirX * step;
            ny = unit.y;
        } else if (isWorldPassable(state.arena, unit.x, unit.y + dirY * step, canCrossWater)) {
            nx = unit.x;
            ny = unit.y + dirY * step;
        } else {
            const safe = findNearestPassable(state.arena, unit.x, unit.y, canCrossWater);
            nx = safe.x;
            ny = safe.y;
        }
    }

    if (nx !== unit.x || ny !== unit.y) {
        unit.heading = Math.atan2(ny - unit.y, nx - unit.x);
    }
    const clamped = clampToArena(state.arena, nx, ny);
    unit.x = clamped.x;
    unit.y = clamped.y;
    return false;
}

/** Idle units drift apart slightly when overlapping (post-production pileups). */
export function stepIdleSeparation(state: WarfrontState, unit: UnitState, hash: SpatialHash, dtSec: number): void {
    const canCrossWater = UNIT_TYPES[unit.type].canCrossWater;
    const sep = separationPush(unit, hash, C.SEPARATION_RADIUS * 0.8, false);
    if (sep.x === 0 && sep.y === 0) return;
    const mag = Math.sqrt(sep.x * sep.x + sep.y * sep.y);
    const speed =
        effectiveUnitStats(unit.type, state.research[unit.owner]?.unlocked ?? []).speed * dtSec * 0.5;
    const nx = unit.x + (sep.x / mag) * speed;
    const ny = unit.y + (sep.y / mag) * speed;
    if (isWorldPassable(state.arena, nx, ny, canCrossWater)) {
        const clamped = clampToArena(state.arena, nx, ny);
        unit.x = clamped.x;
        unit.y = clamped.y;
    }
}
