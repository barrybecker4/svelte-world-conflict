import type { StructureTypeId } from '$lib/game/constants/structureTypes';
import type { WarfrontAction } from '$lib/game/actions/types';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { validatePlacement } from '$lib/game/simulation/map/placement';
import type { VisionGrid } from '$lib/game/simulation/map/vision';
import {
    pickAt,
    pickOwnStructureAt,
    selectedEngineers,
    splitSelection
} from '$lib/client/input/selection';

/** Move selected units to a world point (no auto-engage along the way). */
export function buildGroundCommand(
    state: WarfrontState,
    selection: Set<string>,
    slot: number,
    x: number,
    y: number,
    queue: boolean
): WarfrontAction | null {
    return buildUnitGroundOrder(state, selection, slot, x, y, queue, 'move');
}

/** Attack-move selected units to a world point. */
export function buildAttackMoveCommand(
    state: WarfrontState,
    selection: Set<string>,
    slot: number,
    x: number,
    y: number,
    queue: boolean
): WarfrontAction | null {
    return buildUnitGroundOrder(state, selection, slot, x, y, queue, 'attackMove');
}

function buildUnitGroundOrder(
    state: WarfrontState,
    selection: Set<string>,
    slot: number,
    x: number,
    y: number,
    queue: boolean,
    kind: 'move' | 'attackMove'
): WarfrontAction | null {
    const { unitIds } = splitSelection(state, selection);
    if (unitIds.length === 0) return null;
    return { type: 'command', slotIndex: slot, unitIds, order: { kind, x, y }, queue };
}

/** Set rally for selected owned structures (no units in selection). */
export function buildRallyActions(
    state: WarfrontState,
    selection: Set<string>,
    slot: number,
    x: number,
    y: number
): WarfrontAction[] {
    const { unitIds, structureIds } = splitSelection(state, selection);
    if (unitIds.length > 0 || structureIds.length === 0) return [];
    const actions: WarfrontAction[] = [];
    for (const id of structureIds) {
        const s = state.structures[id];
        if (s && s.owner === slot) {
            actions.push({ type: 'setRally', slotIndex: slot, structureId: id, x, y });
        }
    }
    return actions;
}

function buildEnemyAttackAction(
    state: WarfrontState,
    unitIds: string[],
    slot: number,
    pickedId: string,
    worldX: number,
    worldY: number,
    queue: boolean
): WarfrontAction {
    const target = state.units[pickedId] ?? state.structures[pickedId];
    return {
        type: 'command',
        slotIndex: slot,
        unitIds,
        order: {
            kind: 'attack',
            x: target?.x ?? worldX,
            y: target?.y ?? worldY,
            targetId: pickedId
        },
        queue
    };
}

function buildEngineerContextAction(
    state: WarfrontState,
    engineers: string[],
    slot: number,
    worldX: number,
    worldY: number,
    queue: boolean,
    picked: { id: string; kind: 'unit' | 'structure'; owner: number } | null
): WarfrontAction | null {
    // Prefer the structure under the cursor even if a friendly unit overlaps it,
    // so a builder parked on a blueprint doesn't block its own build order.
    const structureId = pickOwnStructureAt(state, worldX, worldY, slot);
    if (structureId) {
        const target = state.structures[structureId]!;
        const orderKind = target.buildProgress < 1 ? 'build' : 'assist';
        return {
            type: 'command',
            slotIndex: slot,
            unitIds: engineers,
            order: { kind: orderKind, x: target.x, y: target.y, targetId: structureId },
            queue
        };
    }
    // Otherwise, repair a friendly unit under the cursor.
    if (picked && picked.owner === slot && picked.kind === 'unit') {
        const target = state.units[picked.id]!;
        const builders = engineers.filter(id => id !== target.id);
        if (builders.length > 0) {
            return {
                type: 'command',
                slotIndex: slot,
                unitIds: builders,
                order: { kind: 'assist', x: target.x, y: target.y, targetId: picked.id },
                queue
            };
        }
    }
    return null;
}

/**
 * Context (right-click) command at a world point: attack enemy, build/assist/repair own
 * structure or unit, or move to ground. Returns null when nothing to issue
 * (e.g. structures-only → use rally).
 */
export function buildContextCommand(
    state: WarfrontState,
    selection: Set<string>,
    slot: number,
    worldX: number,
    worldY: number,
    queue: boolean,
    vision: VisionGrid | null
): { kind: 'rally' } | { kind: 'action'; action: WarfrontAction } | null {
    const { unitIds, structureIds } = splitSelection(state, selection);

    if (unitIds.length === 0 && structureIds.length > 0) {
        return { kind: 'rally' };
    }
    if (unitIds.length === 0) return null;

    const picked = pickAt(state, worldX, worldY, slot, vision);

    if (picked && picked.owner !== slot) {
        return {
            kind: 'action',
            action: buildEnemyAttackAction(
                state,
                unitIds,
                slot,
                picked.id,
                worldX,
                worldY,
                queue
            )
        };
    }

    const engineers = selectedEngineers(state, unitIds);
    if (engineers.length > 0) {
        const engineerAction = buildEngineerContextAction(
            state,
            engineers,
            slot,
            worldX,
            worldY,
            queue,
            picked
        );
        if (engineerAction) return { kind: 'action', action: engineerAction };
    }

    const ground = buildGroundCommand(state, selection, slot, worldX, worldY, queue);
    return ground ? { kind: 'action', action: ground } : null;
}

/** Place structure if valid; null when placement fails. */
export function buildPlaceStructureAction(
    state: WarfrontState,
    selection: Set<string>,
    slot: number,
    structureType: StructureTypeId,
    worldX: number,
    worldY: number,
    queue: boolean
): WarfrontAction | null {
    const placement = validatePlacement(state, structureType, worldX, worldY);
    if (!placement.ok) return null;

    const { unitIds } = splitSelection(state, selection);
    const builders = selectedEngineers(state, unitIds);
    return {
        type: 'placeStructure',
        slotIndex: slot,
        structureType,
        x: placement.x,
        y: placement.y,
        builderIds: builders,
        queue
    };
}
