/**
 * Arena movement: destination A*, per-tick pathfind budget, stepping, stuck recovery.
 *
 * Pathfind budget contract:
 * 1. Budget miss → path = null (defer A* to a later tick; never wall-driving steer)
 * 2. Stuck timeout → path = null
 * 3. Travel with path === null mid-order → setUnitDestination(..., { force: true })
 *
 * Budget wraps both AI and simulateTick via runWithPathfindBudget (player orders
 * outside a tick are uncapped).
 */
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import { effectiveUnitStats } from '#lib/game/research/researchEffects.js';
import type { UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import {
    clampToArena,
    findNearestClearance,
    hasWorldClearance,
    isWorldWater
} from '#lib/game/maps/grid.js';
import { findPath } from '#lib/game/simulation/map/pathfinding.js';
import type { SpatialHash } from '#lib/game/simulation/spatialHash.js';
import { isUnit } from '#lib/game/simulation/spatialHash.js';
import { dist } from '#lib/game/simulation/entityHelpers.js';

const C = WARFRONT_CONSTANTS;
/** Full A* expansion cap for normal moves. */
const FULL_PATH_EXPANSIONS = 6000;
/** Cheaper chase repaths when the unit already has a path. */
const CHASE_PATH_EXPANSIONS = 1800;

/** Bounds A* cost per tickFrame so mass AI attackMove / chase repaths cannot freeze the sim. */
const DEFAULT_PATHFIND_BUDGET = 32;

let inTick = false;
let remaining = DEFAULT_PATHFIND_BUDGET;
let calls = 0;
let spentMs = 0;
let budgetHits = 0;

function beginTickPathfindBudget(budget = DEFAULT_PATHFIND_BUDGET): void {
    inTick = true;
    remaining = budget;
    calls = 0;
    spentMs = 0;
    budgetHits = 0;
}

function endTickPathfindBudget(): void {
    inTick = false;
}

function notePathfindCall(ms: number, usedFullSearch: boolean): void {
    calls += 1;
    spentMs += ms;
    if (!usedFullSearch) budgetHits += 1;
}

/** @returns false when this tick's A* budget is exhausted (defer pathing). */
function consumePathfindSlot(): boolean {
    if (!inTick) return true;
    if (remaining <= 0) return false;
    remaining -= 1;
    return true;
}

/**
 * Run AI + simulateTick under the per-tick pathfind budget.
 * Always ends the budget even if `fn` throws.
 */
export function runWithPathfindBudget<T>(fn: () => T, budget = DEFAULT_PATHFIND_BUDGET): T {
    beginTickPathfindBudget(budget);
    try {
        return fn();
    } finally {
        endTickPathfindBudget();
    }
}

/** Test/diagnostics: reset so searches outside a tick are unlimited. */
export function endPathfindBudgetForTests(): void {
    endTickPathfindBudget();
}

export function getPathfindStats(): {
    calls: number;
    spentMs: number;
    budgetHits: number;
    remaining: number;
    inTick: boolean;
} {
    return { calls, spentMs, budgetHits, remaining, inTick };
}

function canStand(
    state: WarfrontState,
    x: number,
    y: number,
    radius: number,
    canCrossWater: boolean
): boolean {
    return hasWorldClearance(state.arena, x, y, radius, canCrossWater);
}

/**
 * Assign a fresh path toward (x, y), or clear movement when pathing fails.
 * @param opts.chase — cheaper A* expansion cap when already pathing toward a moving target
 * @param opts.force — bypass pathfind budget (stuck recovery only)
 */
export function setUnitDestination(
    state: WarfrontState,
    unit: UnitState,
    x: number,
    y: number,
    opts?: { chase?: boolean; force?: boolean }
): void {
    const target = clampToArena(state.arena, x, y);
    const def = UNIT_TYPES[unit.type];
    const canCrossWater = def.canCrossWater;
    unit.moveStuckTicks = 0;
    const t0 = performance.now();
    if (!opts?.force && !consumePathfindSlot()) {
        // Defer until a later tick — do not install a straight-line waypoint (drives into walls).
        unit.path = null;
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
        expansions,
        def.radius
    );
    notePathfindCall(performance.now() - t0, true);
    unit.path = path;
}

/** Accumulate separation push away from nearby units and structure footprints. */
function separationPush(
    unit: UnitState,
    hash: SpatialHash,
    radius: number,
    unitRadius: number,
    stackedNudge: boolean
): { x: number; y: number } {
    let sepX = 0;
    let sepY = 0;
    hash.forEachInRadius(unit.x, unit.y, radius, (other, d2) => {
        if (other.id === unit.id) return;
        if (isUnit(other)) {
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
            return;
        }
        const structRadius = STRUCTURE_TYPES[other.type].radius;
        const minDist = unitRadius + structRadius + 2;
        const d = Math.sqrt(d2);
        if (d >= minDist) return;
        if (d === 0) {
            sepX += 1;
            return;
        }
        const push = (minDist - d) / minDist;
        sepX += ((unit.x - other.x) / d) * push;
        sepY += ((unit.y - other.y) / d) * push;
    });
    return { x: sepX, y: sepY };
}

/**
 * Advance a moving unit one tick along its path with separation steering.
 * Returns true when the current path is finished.
 * Stuck timeout clears path so callers can force-repath.
 */
export function stepUnitMovement(
    state: WarfrontState,
    unit: UnitState,
    hash: SpatialHash,
    dtSec: number
): boolean {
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
    const progressBaseline = dToWaypoint;

    const isFinal = unit.path.length === 1;
    const reachDist = isFinal ? C.ARRIVAL_BASE_DIST : C.WAYPOINT_REACHED_DIST;
    if (dToWaypoint <= reachDist) {
        unit.path.shift();
        if (unit.path.length === 0) {
            unit.path = null;
            unit.moveStuckTicks = 0;
            return true;
        }
        waypoint = unit.path[0]!;
        dToWaypoint = dist(unit.x, unit.y, waypoint.x, waypoint.y);
    }

    let dirX = dToWaypoint > 0 ? (waypoint.x - unit.x) / dToWaypoint : 0;
    let dirY = dToWaypoint > 0 ? (waypoint.y - unit.y) / dToWaypoint : 0;

    const sep = separationPush(unit, hash, C.SEPARATION_RADIUS, def.radius, true);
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
    let blockedStep = false;

    // Keep the unit disk clear of blocked cells; fall back to axis slides, then eject.
    if (!canStand(state, nx, ny, radius, canCrossWater)) {
        blockedStep = true;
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

    if (unit.path && unit.path.length > 0) {
        const progress = progressBaseline - dist(unit.x, unit.y, unit.path[0]!.x, unit.path[0]!.y);
        // Wall slides can still reduce Euclidean distance — treat blocked steps as stalled.
        if (blockedStep || progress < C.STUCK_MOVE_EPS) {
            unit.moveStuckTicks = (unit.moveStuckTicks ?? 0) + 1;
            if (unit.moveStuckTicks >= C.STUCK_REPATH_TICKS) {
                unit.path = null;
                unit.moveStuckTicks = 0;
            }
        } else {
            unit.moveStuckTicks = 0;
        }
    }

    return false;
}

/** Idle units drift apart slightly when overlapping (post-production pileups). */
export function stepIdleSeparation(
    state: WarfrontState,
    unit: UnitState,
    hash: SpatialHash,
    dtSec: number
): void {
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

    const sep = separationPush(unit, hash, C.SEPARATION_RADIUS * 0.8, radius, false);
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
