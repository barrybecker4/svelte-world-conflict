import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import type { UnitOrder, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import type { CommandOrder } from '$lib/game/actions/types';
import { ownedUnits } from '$lib/game/actions/ownership';
import { isBuilderOnSite } from '$lib/game/simulation/units/buildSite';
import { setUnitDestination } from '$lib/game/simulation/units/movement';
import { dist } from '$lib/game/simulation/entityHelpers';
import { areAllied, isHostile } from '$lib/game/teams/teams';

/** Skip repath when the unit is already executing the same ground order nearby. */
const SAME_DEST_SLOP = 220;

function hasEquivalentGroundOrder(unit: UnitState, order: CommandOrder): boolean {
    if (order.kind !== 'move' && order.kind !== 'attackMove') return false;
    const current = unit.orders[0];
    if (!current || current.kind !== order.kind) return false;
    return dist(current.x, current.y, order.x, order.y) <= SAME_DEST_SLOP;
}

function pushOrder(state: WarfrontState, unit: UnitState, order: UnitOrder, queue: boolean): void {
    if (queue && unit.orders.length > 0) {
        unit.orders.push(order);
        return;
    }
    unit.orders = [order];
    unit.targetId = null;
    unit.path = null;
    if (order.kind === 'attack' || order.kind === 'attackMove') {
        unit.holdFire = false;
    }
    if (order.kind === 'move' || order.kind === 'attackMove') {
        setUnitDestination(state, unit, order.x, order.y);
        return;
    }
    if ((order.kind === 'build' || order.kind === 'assist') && order.targetId) {
        const target = state.structures[order.targetId] ?? state.units[order.targetId];
        if (target && !isBuilderOnSite(unit, target)) {
            setUnitDestination(state, unit, order.x, order.y);
        }
    }
}

/** Spread large groups around the destination so they don't fight for one point. */
function spreadMoveDestinations(
    units: UnitState[],
    x: number,
    y: number
): Array<{ unit: UnitState; x: number; y: number }> {
    const spread = Math.ceil(Math.sqrt(units.length)) * 18;
    return units.map((unit, i) => {
        const jitterAngle = (i / units.length) * Math.PI * 2;
        const jitterDist = i === 0 ? 0 : spread * (0.3 + 0.7 * ((i % 3) / 3));
        return {
            unit,
            x: x + Math.cos(jitterAngle) * jitterDist,
            y: y + Math.sin(jitterAngle) * jitterDist
        };
    });
}

function applyBuildAssistOrders(
    state: WarfrontState,
    slotIndex: number,
    units: UnitState[],
    order: CommandOrder,
    queue: boolean
): boolean {
    if ((order.kind !== 'build' && order.kind !== 'assist') || !order.targetId) return false;

    const structure = state.structures[order.targetId];
    if (structure) {
        if (!areAllied(state, structure.owner, slotIndex)) return true;
        for (const unit of units) {
            if (UNIT_TYPES[unit.type].buildPower <= 0) continue;
            pushOrder(
                state,
                unit,
                { kind: order.kind, x: structure.x, y: structure.y, targetId: order.targetId },
                queue
            );
        }
        return true;
    }

    if (order.kind === 'assist') {
        const targetUnit = state.units[order.targetId];
        if (!targetUnit || !areAllied(state, targetUnit.owner, slotIndex)) return true;
        for (const unit of units) {
            if (UNIT_TYPES[unit.type].buildPower <= 0) continue;
            if (unit.id === targetUnit.id) continue;
            pushOrder(
                state,
                unit,
                { kind: 'assist', x: targetUnit.x, y: targetUnit.y, targetId: order.targetId },
                queue
            );
        }
    }
    return true;
}

function applyAttackOrders(
    state: WarfrontState,
    slotIndex: number,
    units: UnitState[],
    order: CommandOrder,
    queue: boolean
): boolean {
    if (order.kind !== 'attack' || !order.targetId) return false;
    const target = state.units[order.targetId] ?? state.structures[order.targetId];
    if (!target || !isHostile(state, target.owner, slotIndex)) return true;
    for (const unit of units) {
        pushOrder(
            state,
            unit,
            { kind: 'attack', x: order.x, y: order.y, targetId: order.targetId },
            queue
        );
    }
    return true;
}

function applyMoveOrders(
    state: WarfrontState,
    units: UnitState[],
    order: CommandOrder,
    queue: boolean
): void {
    if (order.kind !== 'move' && order.kind !== 'attackMove') return;
    // Avoid mass A* storms when AI re-issues the same wave every decision interval.
    const needing = queue ? units : units.filter(u => !hasEquivalentGroundOrder(u, order));
    if (needing.length === 0) return;
    for (const dest of spreadMoveDestinations(needing, order.x, order.y)) {
        pushOrder(state, dest.unit, { kind: order.kind, x: dest.x, y: dest.y }, queue);
    }
}

export function applyCommand(
    state: WarfrontState,
    slotIndex: number,
    unitIds: string[],
    order: CommandOrder,
    queue: boolean
): void {
    const units = ownedUnits(state, slotIndex, unitIds);
    if (units.length === 0) return;

    if (applyBuildAssistOrders(state, slotIndex, units, order, queue)) return;
    if (applyAttackOrders(state, slotIndex, units, order, queue)) return;
    applyMoveOrders(state, units, order, queue);
}
