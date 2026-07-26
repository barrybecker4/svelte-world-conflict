import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import { effectiveStructureMaxHp, effectiveUnitMaxHp, effectiveUnitStats } from '$lib/game/research/researchEffects';
import type { UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { builderSettleRange } from '$lib/game/simulation/buildSite';
import { entityRadius, getEntity, dist, isConstructionBegun } from '$lib/game/simulation/entityHelpers';
import { acquireTarget, fireAt, unitWeapon } from '$lib/game/simulation/combat';
import { setUnitDestination, stepIdleSeparation, stepUnitMovement } from '$lib/game/simulation/movement';
import type { SpatialHash } from '$lib/game/simulation/spatialHash';

const C = WARFRONT_CONSTANTS;
/** Re-path toward a moving chase target when it strays this far from the path end. */
const CHASE_REPATH_DIST = 60;

export function stepUnit(state: WarfrontState, unit: UnitState, hash: SpatialHash, dtSec: number): void {
    if (unit.fireCooldown > 0) unit.fireCooldown -= dtSec;
    if (unit.scanCooldown > 0) unit.scanCooldown -= 1;

    const order = unit.orders[0];
    if (!order) {
        stepIdleUnit(state, unit, hash, dtSec);
        return;
    }

    switch (order.kind) {
        case 'move':
            if (stepTravel(state, unit, hash, dtSec, order.x, order.y)) {
                advanceOrder(state, unit);
            }
            break;
        case 'attackMove':
            stepAttackMove(state, unit, hash, dtSec, order.x, order.y);
            break;
        case 'attack':
            stepAttackOrder(state, unit, hash, dtSec);
            break;
        case 'build':
        case 'assist':
            stepBuildOrder(state, unit, hash, dtSec);
            break;
    }
}

function advanceOrder(state: WarfrontState, unit: UnitState): void {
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
function stepTravel(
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
        if (unit.path === null) return true;
    }
    return stepUnitMovement(state, unit, hash, dtSec);
}

function stepAttackMove(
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

function stepAttackOrder(state: WarfrontState, unit: UnitState, hash: SpatialHash, dtSec: number): void {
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

function stepBuildOrder(state: WarfrontState, unit: UnitState, hash: SpatialHash, dtSec: number): void {
    const order = unit.orders[0]!;
    const structure = order.targetId ? state.structures[order.targetId] : null;
    const unitTarget = order.targetId ? state.units[order.targetId] : null;
    const target = structure ?? unitTarget;
    if (!target) {
        advanceOrder(state, unit);
        return;
    }
    if (order.kind === 'build') {
        if (!structure || structure.buildProgress >= 1) {
            advanceOrder(state, unit);
            return;
        }
    } else if (order.kind === 'assist') {
        const unlocked = state.research[unit.owner]?.unlocked ?? [];
        if (structure) {
            const maxHp = effectiveStructureMaxHp(structure.type, unlocked);
            if (structure.hp >= maxHp && !STRUCTURE_TYPES[structure.type].isFactory) {
                advanceOrder(state, unit);
                return;
            }
        } else if (unitTarget) {
            if (unitTarget.hp >= effectiveUnitMaxHp(unitTarget.type, unlocked)) {
                advanceOrder(state, unit);
                return;
            }
        }
    }

    // Path arrival can stop short of the approach cell; settle a bit further out so we don't
    // weave around the footprint (separation + turning = rotational cha-cha).
    const settleRange = builderSettleRange(unit, target);
    const d = dist(unit.x, unit.y, target.x, target.y);

    if (d <= settleRange) {
        unit.path = null;
        unit.heading = Math.atan2(target.y - unit.y, target.x - unit.x);
        if (unitTarget) {
            order.x = unitTarget.x;
            order.y = unitTarget.y;
        }
        return;
    }

    if (unitTarget) {
        order.x = unitTarget.x;
        order.y = unitTarget.y;
        chase(state, unit, unitTarget.x, unitTarget.y);
        if (unit.path === null) return;
        const headingBefore = unit.heading;
        stepUnitMovement(state, unit, hash, dtSec);
        const dAfter = dist(unit.x, unit.y, unitTarget.x, unitTarget.y);
        if (dAfter <= settleRange) {
            unit.path = null;
            unit.heading = Math.atan2(unitTarget.y - unit.y, unitTarget.x - unit.x);
            return;
        }
        if (dAfter > settleRange * 1.75) {
            unit.heading = Math.atan2(unitTarget.y - unit.y, unitTarget.x - unit.x);
        } else {
            unit.heading = headingBefore;
        }
        return;
    }

    if (unit.path === null) {
        setUnitDestination(state, unit, target.x, target.y);
        // Pathfail: keep the build order and retry next tick (do not orphan the blueprint).
        if (unit.path === null) return;
    }

    const headingBefore = unit.heading;
    stepUnitMovement(state, unit, hash, dtSec);
    const dAfter = dist(unit.x, unit.y, target.x, target.y);
    if (dAfter <= settleRange) {
        unit.path = null;
        unit.heading = Math.atan2(target.y - unit.y, target.x - unit.x);
        return;
    }
    // Far out: face the job site. Near the footprint: keep heading frozen so separation
    // weaving does not spin the engineer (movement would otherwise rewrite facing each tick).
    if (dAfter > settleRange * 1.75) {
        unit.heading = Math.atan2(target.y - unit.y, target.x - unit.x);
    } else {
        unit.heading = headingBefore;
    }
}

/** Idle: armed units return fire on enemies in range but hold position (unless holdFire). */
function stepIdleUnit(state: WarfrontState, unit: UnitState, hash: SpatialHash, dtSec: number): void {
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
    if (!target || target.owner === unit.owner) return false;
    if (!('orders' in target) && !isConstructionBegun(target)) return false;
    return true;
}

function chase(state: WarfrontState, unit: UnitState, targetX: number, targetY: number): void {
    if (unit.path && unit.path.length > 0) {
        const end = unit.path[unit.path.length - 1]!;
        if (dist(end.x, end.y, targetX, targetY) <= CHASE_REPATH_DIST) return;
    }
    setUnitDestination(state, unit, targetX, targetY);
}
