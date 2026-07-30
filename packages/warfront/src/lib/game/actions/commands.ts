import { STRUCTURE_TYPES, type StructureTypeId } from '$lib/game/constants/structureTypes';
import { hasResearch } from '$lib/game/constants/researchEligibility';
import { UNIT_TYPES, type UnitTypeId } from '$lib/game/constants/unitTypes';
import type { StructureState, UnitOrder, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import type { CommandOrder } from '$lib/game/actions/types';
import { isBuilderOnSite } from '$lib/game/simulation/units/buildSite';
import { distSq, nextEntityId } from '$lib/game/simulation/entityHelpers';
import { setUnitDestination } from '$lib/game/simulation/units/movement';
import { blockStructureCells, validatePlacement } from '$lib/game/simulation/map/placement';
import { areAllied, isHostile } from '$lib/game/teams/teams';

export function isPlaying(state: WarfrontState): boolean {
    return state.phase === 'playing';
}

export function ownedUnits(state: WarfrontState, slotIndex: number, unitIds: string[]): UnitState[] {
    if (!isPlaying(state)) return [];
    const units: UnitState[] = [];
    for (const id of unitIds) {
        const unit = state.units[id];
        if (unit && unit.owner === slotIndex) units.push(unit);
    }
    return units;
}

export function ownedStructure(state: WarfrontState, slotIndex: number, structureId: string): StructureState | null {
    if (!isPlaying(state)) return null;
    const structure = state.structures[structureId];
    if (!structure || structure.owner !== slotIndex) return null;
    return structure;
}

export function canProduce(
    state: WarfrontState,
    structure: StructureState,
    slotIndex: number,
    unitType: UnitTypeId
): boolean {
    const def = UNIT_TYPES[unitType];
    if (!def) return false;
    const structDef = STRUCTURE_TYPES[structure.type];
    if (!structDef.isFactory) return false;
    // The HQ is a fallback factory: engineers only.
    if (structure.type === 'hq' && unitType !== 'engineer') return false;
    if (def.requiresResearch && !hasResearch(state.research[slotIndex]?.unlocked ?? [], def.requiresResearch)) {
        return false;
    }
    return true;
}

/**
 * Builders for a place/build order: selected engineers when any are selected,
 * otherwise the nearest idle engineer (or nearest busy one to queue onto).
 */
export function resolveBuilders(
    state: WarfrontState,
    slotIndex: number,
    builderIds: readonly string[],
    x: number,
    y: number
): UnitState[] {
    if (!isPlaying(state)) return [];

    const selected: UnitState[] = [];
    for (const id of builderIds) {
        const unit = state.units[id];
        if (unit && unit.owner === slotIndex && UNIT_TYPES[unit.type].buildPower > 0) {
            selected.push(unit);
        }
    }
    if (selected.length > 0) return selected;

    const candidates = Object.values(state.units)
        .filter(u => u.owner === slotIndex && UNIT_TYPES[u.type].buildPower > 0)
        .sort((a, b) => distSq(a.x, a.y, x, y) - distSq(b.x, b.y, x, y));

    const idle = candidates.find(u => u.orders.length === 0);
    if (idle) return [idle];
    if (candidates.length > 0) return [candidates[0]!];
    return [];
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

function createBlueprintStructure(
    state: WarfrontState,
    slotIndex: number,
    structureType: StructureTypeId,
    x: number,
    y: number
): StructureState | null {
    const placement = validatePlacement(state, structureType, x, y);
    if (!placement.ok) return null;

    const def = STRUCTURE_TYPES[structureType];
    const structure: StructureState = {
        id: nextEntityId(state, 's'),
        owner: slotIndex,
        type: structureType,
        x: placement.x,
        y: placement.y,
        hp: Math.max(1, def.maxHp * 0.1),
        buildProgress: 0,
        buildQueue: [],
        production: null,
        autoBuild: [],
        rallyX: null,
        rallyY: null,
        mineId: placement.mine?.id ?? null,
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0,
        holdFire: false,
        heading: 0,
        blockedCells: [],
        shieldPool: 0,
        shieldQuietTicks: 0
    };
    structure.blockedCells = blockStructureCells(state, placement.x, placement.y, structureType);
    state.structures[structure.id] = structure;
    if (placement.mine) placement.mine.extractorId = structure.id;
    return structure;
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

    if ((order.kind === 'build' || order.kind === 'assist') && order.targetId) {
        const structure = state.structures[order.targetId];
        if (structure) {
            if (!areAllied(state, structure.owner, slotIndex)) return;
            for (const unit of units) {
                if (UNIT_TYPES[unit.type].buildPower <= 0) continue;
                pushOrder(state, unit, { kind: order.kind, x: structure.x, y: structure.y, targetId: order.targetId }, queue);
            }
            return;
        }
        if (order.kind === 'assist') {
            const targetUnit = state.units[order.targetId];
            if (!targetUnit || !areAllied(state, targetUnit.owner, slotIndex)) return;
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
        return;
    }

    if (order.kind === 'attack' && order.targetId) {
        const target = state.units[order.targetId] ?? state.structures[order.targetId];
        if (target && !isHostile(state, target.owner, slotIndex)) return;
        for (const unit of units) {
            pushOrder(state, unit, { kind: 'attack', x: order.x, y: order.y, targetId: order.targetId }, queue);
        }
        return;
    }

    if (order.kind === 'move' || order.kind === 'attackMove') {
        for (const dest of spreadMoveDestinations(units, order.x, order.y)) {
            pushOrder(state, dest.unit, { kind: order.kind, x: dest.x, y: dest.y }, queue);
        }
    }
}

/** Place a blueprint and send builders to it. Returns the structure or null when placement failed. */
export function applyPlaceStructure(
    state: WarfrontState,
    slotIndex: number,
    structureType: StructureTypeId,
    x: number,
    y: number,
    builderIds: string[],
    queue: boolean
): StructureState | null {
    if (!isPlaying(state)) return null;
    const def = STRUCTURE_TYPES[structureType];
    if (!def || def.unique) return null;
    if (def.requiresResearch && !hasResearch(state.research[slotIndex]?.unlocked ?? [], def.requiresResearch)) {
        return null;
    }

    const structure = createBlueprintStructure(state, slotIndex, structureType, x, y);
    if (!structure) return null;

    const builders = resolveBuilders(state, slotIndex, builderIds, structure.x, structure.y);
    for (const builder of builders) {
        pushOrder(state, builder, { kind: 'build', x: structure.x, y: structure.y, targetId: structure.id }, queue);
    }
    return structure;
}
