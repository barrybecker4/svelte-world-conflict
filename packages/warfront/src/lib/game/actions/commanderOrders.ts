import { isStationaryArtillery, STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES, type UnitTypeId } from '#lib/game/constants/unitTypes.js';
import type { UnitOrder, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { CommandOrder } from '#lib/game/actions/types.js';
import { canProduce, ownedStructure, ownedUnits } from '#lib/game/actions/ownership.js';
import { refundProduction } from '#lib/game/actions/demolish.js';
import { normalizeAutoBuild } from '#lib/game/maps/normalizeArena.js';
import { isBuilderOnSite } from '#lib/game/simulation/construction/constructionWork.js';
import { setUnitDestination } from '#lib/game/simulation/units/movement.js';
import { dist, isConstructionBegun, isStructureComplete } from '#lib/game/simulation/entityHelpers.js';
import { unblockCells } from '#lib/game/simulation/map/placement.js';
import { areAllied, isHostile } from '#lib/game/teams/teams.js';

function isTargetedByAnyBuilder(state: WarfrontState, structureId: string): boolean {
    for (const id in state.units) {
        if (state.units[id]!.orders.some(o => o.kind === 'build' && o.targetId === structureId)) return true;
    }
    return false;
}

/**
 * Remove never-started blueprints whose last build order was just dropped, so replacing an
 * engineer's queue does not leave orphan ghosts on the map (and blocked cells / deposits).
 */
function releaseOrphanBlueprints(state: WarfrontState, dropped: UnitOrder[]): void {
    for (const order of dropped) {
        if (order.kind !== 'build' || !order.targetId) continue;
        const structure = state.structures[order.targetId];
        if (!structure || isConstructionBegun(structure)) continue;
        if (isTargetedByAnyBuilder(state, structure.id)) continue;
        delete state.structures[structure.id];
        unblockCells(state, structure.blockedCells);
        if (structure.mineId) {
            const mine = state.arena.mines.find(m => m.id === structure.mineId);
            if (mine?.extractorId === structure.id) mine.extractorId = null;
        }
    }
}

/** Skip repath when the unit is already executing the same ground order nearby. */
const SAME_DEST_SLOP = 220;

function hasEquivalentGroundOrder(unit: UnitState, order: CommandOrder): boolean {
    if (order.kind !== 'move' && order.kind !== 'attackMove') return false;
    const current = unit.orders[0];
    if (!current || current.kind !== order.kind) return false;
    return dist(current.x, current.y, order.x, order.y) <= SAME_DEST_SLOP;
}

/**
 * Assign a unit order (replace or queue). Shared by click-command and place-structure
 * so queue / holdFire / path rules cannot diverge.
 */
export function assignUnitOrder(
    state: WarfrontState,
    unit: UnitState,
    order: UnitOrder,
    queue: boolean
): void {
    if (queue && unit.orders.length > 0) {
        unit.orders.push(order);
        return;
    }
    const dropped = unit.orders;
    unit.orders = [order];
    releaseOrphanBlueprints(state, dropped);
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
            assignUnitOrder(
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
            assignUnitOrder(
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
        assignUnitOrder(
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
        assignUnitOrder(state, dest.unit, { kind: order.kind, x: dest.x, y: dest.y }, queue);
    }
}

/** Unit move / attack-move / attack / build / assist. */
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

/** Clear orders and hold fire until the next attack or attack-move. */
export function applyStop(state: WarfrontState, slotIndex: number, unitIds: string[]): void {
    for (const unit of ownedUnits(state, slotIndex, unitIds)) {
        unit.orders = [];
        unit.path = null;
        unit.targetId = null;
        unit.holdFire = true;
    }
}

/** Stationary Artillery / Heavy Artillery Hold Fire toggle. */
export function applySetHoldFire(
    state: WarfrontState,
    slotIndex: number,
    structureIds: string[],
    holdFire: boolean
): void {
    for (const structureId of structureIds) {
        const structure = ownedStructure(state, slotIndex, structureId);
        if (
            structure &&
            isStationaryArtillery(structure.type) &&
            isStructureComplete(structure)
        ) {
            structure.holdFire = holdFire;
            if (holdFire) structure.targetId = null;
        }
    }
}

/** Enqueue a unit at a Land Factory / HQ when canProduce allows. */
export function applyQueueUnit(
    state: WarfrontState,
    slotIndex: number,
    structureId: string,
    unitType: UnitTypeId
): void {
    const structure = ownedStructure(state, slotIndex, structureId);
    if (structure && canProduce(state, structure, slotIndex, unitType)) {
        structure.buildQueue.push(unitType);
    }
}

/** Toggle a unit type in a factory's auto-build list. */
export function applySetAutoBuild(
    state: WarfrontState,
    slotIndex: number,
    structureId: string,
    unitType: UnitTypeId
): void {
    const structure = ownedStructure(state, slotIndex, structureId);
    if (!structure) return;
    structure.autoBuild = normalizeAutoBuild(structure.autoBuild);
    const idx = structure.autoBuild.indexOf(unitType);
    if (idx >= 0) {
        structure.autoBuild.splice(idx, 1);
    } else if (canProduce(state, structure, slotIndex, unitType)) {
        structure.autoBuild.push(unitType);
    }
}

/**
 * Replace auto-build with a single desired type (AI Land Factory composition).
 * No-op when already set or canProduce rejects.
 */
export function applyReplaceAutoBuild(
    state: WarfrontState,
    slotIndex: number,
    structureId: string,
    unitType: UnitTypeId
): void {
    const structure = ownedStructure(state, slotIndex, structureId);
    if (!structure) return;
    const current = normalizeAutoBuild(structure.autoBuild);
    structure.autoBuild = current;
    if (current.length === 1 && current[0] === unitType) return;
    if (!canProduce(state, structure, slotIndex, unitType)) return;
    structure.autoBuild = [unitType];
}

/** Clear factory queue and refund any in-progress production. */
export function applyClearQueue(
    state: WarfrontState,
    slotIndex: number,
    structureId: string
): void {
    const structure = ownedStructure(state, slotIndex, structureId);
    if (!structure) return;
    refundProduction(state, slotIndex, structure.production);
    structure.buildQueue = [];
    structure.production = null;
}

/** Set Land Factory rally point. */
export function applySetRally(
    state: WarfrontState,
    slotIndex: number,
    structureId: string,
    x: number,
    y: number
): void {
    const structure = ownedStructure(state, slotIndex, structureId);
    if (structure && STRUCTURE_TYPES[structure.type].isFactory) {
        structure.rallyX = x;
        structure.rallyY = y;
    }
}
