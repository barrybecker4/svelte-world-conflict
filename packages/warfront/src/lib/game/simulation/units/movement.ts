import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import { effectiveUnitStats } from '$lib/game/research/researchEffects';
import type { UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import {
    clampToArena,
    findNearestClearance,
    hasWorldClearance,
    isWorldWater
} from '$lib/game/maps/grid';
import { findPath } from '$lib/game/simulation/map/pathfinding';
import {
    cheapSteerPath,
    consumePathfindSlot,
    notePathfindCall
} from '$lib/game/simulation/map/pathfindBudget';
import type { SpatialHash } from '$lib/game/simulation/spatialHash';
import { isUnit } from '$lib/game/simulation/spatialHash';
import { dist } from '$lib/game/simulation/entityHelpers';

const C = WARFRONT_CONSTANTS;
/** Full A* expansion cap for normal moves. */
const FULL_PATH_EXPANSIONS = 6000;
/** Cheaper chase repaths when the unit already has a path. */
const CHASE_PATH_EXPANSIONS = 1800;

function canStand(
    state: WarfrontState,
    x: number,
    y: number,
    radius: number,
    canCrossWater: boolean
): boolean {
    return hasWorldClearance(state.arena, x, y, radius, canCrossWater);
}

/** Assign a fresh path toward (x, y), or clear movement when pathing fails. */
export function setUnitDestination(
    state: WarfrontState,
    unit: UnitState,
    x: number,
    y: number,
    opts?: { chase?: boolean }
): void {
    const target = clampToArena(state.arena, x, y);
    const canCrossWater = UNIT_TYPES[unit.type].canCrossWater;
    const t0 = performance.now();
    if (!consumePathfindSlot()) {
        // Stay responsive under mass repath storms (AI waves / big battles).
        unit.path = cheapSteerPath(target.x, target.y);
        notePathfindCall(performance.now() - t0, false);
        return;
    }
    const expansions = opts?.chase ? CHASE_PATH_EXPANSIONS : FULL_PATH_EXPANSIONS;
    const path = findPath(
        state.arena,
        unit.x,
        unit.y,
        target.x,
        target.y,
        canCrossWater,
        expansions
    );
    notePathfindCall(performance.now() - t0, true);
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
    const radius = def.radius;

    // Keep the unit disk clear of blocked cells; fall back to axis slides, then eject.
    if (!canStand(state, nx, ny, radius, canCrossWater)) {
        if (canStand(state, unit.x + dirX * step, unit.y, radius, canCrossWater)) {
            nx = unit.x + dirX * step;
            ny = unit.y;
        } else if (canStand(state, unit.x, unit.y + dirY * step, radius, canCrossWater)) {
            nx = unit.x;
            ny = unit.y + dirY * step;
        } else {
            const safe = findNearestClearance(state.arena, unit.x, unit.y, radius, canCrossWater);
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
    const def = UNIT_TYPES[unit.type];
    const canCrossWater = def.canCrossWater;
    const radius = def.radius;

    // Eject units that somehow ended up overlapping blocked terrain.
    if (!canStand(state, unit.x, unit.y, radius, canCrossWater)) {
        const safe = findNearestClearance(state.arena, unit.x, unit.y, radius, canCrossWater);
        const clamped = clampToArena(state.arena, safe.x, safe.y);
        unit.x = clamped.x;
        unit.y = clamped.y;
        return;
    }

    const sep = separationPush(unit, hash, C.SEPARATION_RADIUS * 0.8, false);
    if (sep.x === 0 && sep.y === 0) return;
    const mag = Math.sqrt(sep.x * sep.x + sep.y * sep.y);
    const speed =
        effectiveUnitStats(unit.type, state.research[unit.owner]?.unlocked ?? []).speed * dtSec * 0.5;
    const nx = unit.x + (sep.x / mag) * speed;
    const ny = unit.y + (sep.y / mag) * speed;
    if (canStand(state, nx, ny, radius, canCrossWater)) {
        const clamped = clampToArena(state.arena, nx, ny);
        unit.x = clamped.x;
        unit.y = clamped.y;
    }
}
