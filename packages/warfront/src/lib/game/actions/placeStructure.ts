import { STRUCTURE_TYPES, type StructureTypeId } from '$lib/game/constants/structureTypes';
import { hasResearch } from '$lib/game/constants/researchEligibility';
import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import type { StructureState, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { makeStructureState } from '$lib/game/actions/makeStructureState';
import { isPlaying } from '$lib/game/actions/ownership';
import { isBuilderOnSite } from '$lib/game/simulation/units/buildSite';
import { distSq, nextEntityId } from '$lib/game/simulation/entityHelpers';
import { setUnitDestination } from '$lib/game/simulation/units/movement';
import {
    blockStructureCells,
    type PlacementResult,
    validatePlacement
} from '$lib/game/simulation/map/placement';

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

function assignBuildOrder(
    state: WarfrontState,
    builder: UnitState,
    structure: StructureState,
    queue: boolean
): void {
    const order = {
        kind: 'build' as const,
        x: structure.x,
        y: structure.y,
        targetId: structure.id
    };
    if (queue && builder.orders.length > 0) {
        builder.orders.push(order);
        return;
    }
    builder.orders = [order];
    builder.targetId = null;
    builder.path = null;
    if (!isBuilderOnSite(builder, structure)) {
        setUnitDestination(state, builder, structure.x, structure.y);
    }
}

function createBlueprintFromPlacement(
    state: WarfrontState,
    slotIndex: number,
    structureType: StructureTypeId,
    placement: PlacementResult
): StructureState {
    const def = STRUCTURE_TYPES[structureType];
    const structure = makeStructureState({
        id: nextEntityId(state, 's'),
        owner: slotIndex,
        type: structureType,
        x: placement.x,
        y: placement.y,
        hp: Math.max(1, def.maxHp * 0.1),
        buildProgress: 0,
        mineId: placement.mine?.id ?? null
    });
    structure.blockedCells = blockStructureCells(state, placement.x, placement.y, structureType);
    state.structures[structure.id] = structure;
    if (placement.mine) placement.mine.extractorId = structure.id;
    return structure;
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
    if (
        def.requiresResearch &&
        !hasResearch(state.research[slotIndex]?.unlocked ?? [], def.requiresResearch)
    ) {
        return null;
    }

    const placement = validatePlacement(state, structureType, x, y);
    if (!placement.ok) return null;

    const builders = resolveBuilders(state, slotIndex, builderIds, placement.x, placement.y);
    if (builders.length === 0) return null;

    const structure = createBlueprintFromPlacement(state, slotIndex, structureType, placement);
    for (const builder of builders) {
        assignBuildOrder(state, builder, structure, queue);
    }
    return structure;
}
