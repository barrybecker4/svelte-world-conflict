import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { effectiveUnitStats } from '#lib/game/research/researchEffects.js';
import type { UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { entityRadius, getEntity, dist, isConstructionBegun } from '#lib/game/simulation/entityHelpers.js';
import { acquireTarget, fireAt, unitWeapon } from '#lib/game/simulation/combat/combat.js';
import { setUnitDestination, stepIdleSeparation, stepUnitMovement } from '#lib/game/simulation/units/movement.js';
import type { SpatialHash } from '#lib/game/simulation/spatialHash.js';
import { areAllied } from '#lib/game/teams/teams.js';

const C = WARFRONT_CONSTANTS;
/** Re-path toward a moving chase target when it strays this far from the path end. */
const CHASE_REPATH_DIST = 60;

export function advanceOrder(state: WarfrontState, unit: UnitState): void {
    unit.orders.shift();
    unit.path = null;
    unit.targetId = null;
    const next = unit.orders[0];
    if (next && (next.kind === 'attack' || next.kind === 'attackMove')) {
        unit.holdFire = false;
    }
    if (next && (next.kind === 'move' || next.kind === 'attackMove')) {
        setUnitDestination(state, unit, next.x, next.y);
    }
}

/** Move along path toward (x, y); true when arrived. */
export function stepTravel(
    state: WarfrontState,
    unit: UnitState,
    hash: SpatialHash,
    dtSec: number,
    x: number,
    y: number
): boolean {
    if (unit.path === null) {
        if (dist(unit.x, unit.y, x, y) <= C.ARRIVAL_BASE_DIST) return true;
        setUnitDestination(state, unit, x, y);
        if (unit.path === null) return false;
    }
    if (stepUnitMovement(state, unit, hash, dtSec)) return true;
    // Stuck recovery cleared the path — force a real A* so budget fallback can't re-stick us.
    if (unit.path === null && dist(unit.x, unit.y, x, y) > C.ARRIVAL_BASE_DIST) {
        setUnitDestination(state, unit, x, y, { force: true });
    }
    return false;
}

export function stepAttackMove(
    state: WarfrontState,
    unit: UnitState,
    hash: SpatialHash,
    dtSec: number,
    x: number,
    y: number
): void {
    const weapon = unitWeapon(state, unit);
    if (!weapon) {
        if (stepTravel(state, unit, hash, dtSec, x, y)) advanceOrder(state, unit);
        return;
    }

    const vision = effectiveUnitStats(unit.type, state.research[unit.owner]?.unlocked ?? []).visionRange;
    refreshTarget(state, unit, hash, Math.max(vision, weapon.range));

    if (engageOrChase(state, unit, hash, dtSec, weapon.range, true)) return;

    if (stepTravel(state, unit, hash, dtSec, x, y)) advanceOrder(state, unit);
}

export function stepAttackOrder(state: WarfrontState, unit: UnitState, hash: SpatialHash, dtSec: number): void {
    const order = unit.orders[0]!;
    const target = order.targetId ? getEntity(state, order.targetId) : null;
    if (!target) {
        advanceOrder(state, unit);
        return;
    }
    // Queued blueprints are invulnerable until construction begins — drop the attack.
    if (!('orders' in target) && !isConstructionBegun(target)) {
        advanceOrder(state, unit);
        return;
    }
    const weapon = unitWeapon(state, unit);
    if (!weapon) {
        advanceOrder(state, unit);
        return;
    }
    unit.targetId = order.targetId!;
    engageOrChase(state, unit, hash, dtSec, weapon.range, true);
}

/** Idle: armed units return fire on enemies in range but hold position (unless holdFire). */
export function stepIdleUnit(state: WarfrontState, unit: UnitState, hash: SpatialHash, dtSec: number): void {
    const weapon = unitWeapon(state, unit);
    if (weapon && !unit.holdFire) {
        refreshTarget(state, unit, hash, weapon.range);
        if (engageOrChase(state, unit, hash, dtSec, weapon.range, false)) return;
    }
    if (unit.holdFire) unit.targetId = null;
    stepIdleSeparation(state, unit, hash, dtSec);
}

function refreshTarget(
    state: WarfrontState,
    unit: UnitState,
    hash: SpatialHash,
    scanRange: number
): void {
    if (validTarget(state, unit)) return;
    unit.targetId = null;
    if (unit.scanCooldown > 0) return;
    unit.scanCooldown = C.TARGET_SCAN_INTERVAL_TICKS;
    unit.targetId = acquireTarget(state, hash, unit.x, unit.y, unit.owner, scanRange);
}

/**
 * Fire if target in range; optionally chase if out of range.
 * Returns true when the unit acted on a target (fired or chased).
 */
export function engageOrChase(
    state: WarfrontState,
    unit: UnitState,
    hash: SpatialHash,
    dtSec: number,
    weaponRange: number,
    chaseOutOfRange: boolean
): boolean {
    const weapon = unitWeapon(state, unit);
    if (!weapon || !unit.targetId) return false;
    const target = getEntity(state, unit.targetId);
    if (!target) {
        unit.targetId = null;
        return false;
    }
    const range = weaponRange + entityRadius(target);
    const d = dist(unit.x, unit.y, target.x, target.y);
    if (d <= range) {
        unit.path = null;
        unit.heading = Math.atan2(target.y - unit.y, target.x - unit.x);
        fireAt(state, unit, weapon, unit.targetId, unit);
        return true;
    }
    if (!chaseOutOfRange) {
        unit.targetId = null;
        return false;
    }
    chase(state, unit, target.x, target.y);
    stepUnitMovement(state, unit, hash, dtSec);
    return true;
}

function validTarget(state: WarfrontState, unit: UnitState): boolean {
    if (!unit.targetId) return false;
    const target = getEntity(state, unit.targetId);
    if (!target || areAllied(state, target.owner, unit.owner)) return false;
    if (!('orders' in target) && !isConstructionBegun(target)) return false;
    return true;
}

export function chase(state: WarfrontState, unit: UnitState, targetX: number, targetY: number): void {
    if (unit.path && unit.path.length > 0) {
        const end = unit.path[unit.path.length - 1]!;
        if (dist(end.x, end.y, targetX, targetY) <= CHASE_REPATH_DIST) return;
    }
    setUnitDestination(state, unit, targetX, targetY, { chase: true });
}
