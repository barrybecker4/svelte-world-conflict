import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { effectiveStructureMaxHp, effectiveUnitMaxHp } from '#lib/game/research/researchEffects.js';
import type { UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { builderSettleRange } from '#lib/game/simulation/construction/constructionWork.js';
import { dist } from '#lib/game/simulation/entityHelpers.js';
import { setUnitDestination, stepUnitMovement } from '#lib/game/simulation/units/movement.js';
import type { SpatialHash } from '#lib/game/simulation/spatialHash.js';
import { advanceOrder, chase } from '#lib/game/simulation/units/unitOrders.js';

function faceToward(unit: UnitState, x: number, y: number): void {
    unit.heading = Math.atan2(y - unit.y, x - unit.x);
}

/** Clear path and face target when within settle range. Returns true when settled. */
function settleIfInRange(
    unit: UnitState,
    targetX: number,
    targetY: number,
    settleRange: number
): boolean {
    if (dist(unit.x, unit.y, targetX, targetY) > settleRange) return false;
    unit.path = null;
    faceToward(unit, targetX, targetY);
    return true;
}

/**
 * Move toward a job site; face the site when far, freeze heading near the footprint
 * so separation weaving does not spin the engineer.
 */
function stepApproachWithFrozenHeading(
    state: WarfrontState,
    unit: UnitState,
    hash: SpatialHash,
    dtSec: number,
    targetX: number,
    targetY: number,
    settleRange: number
): void {
    const headingBefore = unit.heading;
    stepUnitMovement(state, unit, hash, dtSec);
    if (settleIfInRange(unit, targetX, targetY, settleRange)) return;
    const dAfter = dist(unit.x, unit.y, targetX, targetY);
    if (dAfter > settleRange * 1.75) {
        faceToward(unit, targetX, targetY);
    } else {
        unit.heading = headingBefore;
    }
}

function buildOrderDone(state: WarfrontState, unit: UnitState): boolean {
    const order = unit.orders[0]!;
    const structure = order.targetId ? state.structures[order.targetId] : null;
    const unitTarget = order.targetId ? state.units[order.targetId] : null;
    const target = structure ?? unitTarget;
    if (!target) {
        advanceOrder(state, unit);
        return true;
    }
    if (order.kind === 'build') {
        if (!structure || structure.buildProgress >= 1) {
            advanceOrder(state, unit);
            return true;
        }
        return false;
    }
    if (order.kind !== 'assist') return false;

    if (structure) {
        const unlocked = state.research[structure.owner]?.unlocked ?? [];
        const maxHp = effectiveStructureMaxHp(structure.type, unlocked);
        if (structure.hp >= maxHp && !STRUCTURE_TYPES[structure.type].isFactory) {
            advanceOrder(state, unit);
            return true;
        }
    } else if (unitTarget) {
        const unlocked = state.research[unitTarget.owner]?.unlocked ?? [];
        if (unitTarget.hp >= effectiveUnitMaxHp(unitTarget.type, unlocked)) {
            advanceOrder(state, unit);
            return true;
        }
    }
    return false;
}

export function stepBuildOrder(state: WarfrontState, unit: UnitState, hash: SpatialHash, dtSec: number): void {
    if (buildOrderDone(state, unit)) return;

    const order = unit.orders[0]!;
    const structure = order.targetId ? state.structures[order.targetId] : null;
    const unitTarget = order.targetId ? state.units[order.targetId] : null;
    const target = structure ?? unitTarget;
    if (!target) return;

    // Settle range already includes arrival + cell snap pads (see builderSettleRange).
    const settleRange = builderSettleRange(unit, target);

    if (settleIfInRange(unit, target.x, target.y, settleRange)) {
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
        stepApproachWithFrozenHeading(state, unit, hash, dtSec, unitTarget.x, unitTarget.y, settleRange);
        return;
    }

    if (unit.path === null) {
        setUnitDestination(state, unit, target.x, target.y);
        // Pathfail: keep the build order and retry next tick (do not orphan the blueprint).
        if (unit.path === null) return;
    }

    stepApproachWithFrozenHeading(state, unit, hash, dtSec, target.x, target.y, settleRange);
}
