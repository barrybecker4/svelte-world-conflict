import type { StructureTypeId } from '#lib/game/constants/structureTypes.js';
import { resolveBuilders } from '#lib/game/actions/placeStructure.js';
import type { WarfrontAction } from '#lib/game/actions/types.js';
import type { StructureState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import {
    findIncompleteOwnExtractorNear,
    validatePlacement
} from '#lib/game/simulation/map/placement.js';
import type { VisionGrid } from '#lib/game/simulation/map/vision.js';
import {
    pickAt,
    pickOwnStructureAt,
    selectedEngineers,
    splitSelection
} from '#lib/client/input/selection/index.js';
import { areAllied, isHostile } from '#lib/game/teams/teams.js';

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

function buildOrderForStructure(
    engineers: string[],
    slot: number,
    target: StructureState,
    queue: boolean
): WarfrontAction {
    const orderKind = target.buildProgress < 1 ? 'build' : 'assist';
    return {
        type: 'command',
        slotIndex: slot,
        unitIds: engineers,
        order: { kind: orderKind, x: target.x, y: target.y, targetId: target.id },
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
        return buildOrderForStructure(engineers, slot, state.structures[structureId]!, queue);
    }

    // Right-click on a mine crystal / rim: resume an incomplete extractor blueprint.
    const extractor = findIncompleteOwnExtractorNear(state, slot, worldX, worldY);
    if (extractor) {
        return buildOrderForStructure(engineers, slot, extractor, queue);
    }

    // Otherwise, repair a friendly unit under the cursor.
    if (picked && areAllied(state, picked.owner, slot) && picked.kind === 'unit') {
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

    if (picked && isHostile(state, picked.owner, slot)) {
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
    const { unitIds } = splitSelection(state, selection);
    const selectedBuilders = selectedEngineers(state, unitIds);
    const placement = validatePlacement(state, structureType, worldX, worldY);

    if (placement.ok) {
        const builders = resolveBuilders(state, slot, selectedBuilders, placement.x, placement.y);
        return {
            type: 'placeStructure',
            slotIndex: slot,
            structureType,
            x: placement.x,
            y: placement.y,
            builderIds: builders.map(b => b.id),
            queue
        };
    }

    // Re-clicking an occupied deposit: send builders to the existing incomplete extractor
    // instead of silently failing (common when the blueprint was placed without engineers).
    if (structureType === 'extractor') {
        const extractor = findIncompleteOwnExtractorNear(state, slot, worldX, worldY);
        if (extractor) {
            const builders = resolveBuilders(state, slot, selectedBuilders, extractor.x, extractor.y);
            if (builders.length > 0) {
                return buildOrderForStructure(
                    builders.map(b => b.id),
                    slot,
                    extractor,
                    queue
                );
            }
        }
    }

    return null;
}

/** True when the placement ghost should show as valid (including resume-build on occupied deposits). */
export function isPlacementPreviewOk(
    state: WarfrontState,
    slot: number,
    structureType: StructureTypeId,
    worldX: number,
    worldY: number
): { ok: boolean; x: number; y: number } {
    const placement = validatePlacement(state, structureType, worldX, worldY);
    if (placement.ok) return { ok: true, x: placement.x, y: placement.y };
    if (structureType === 'extractor') {
        const extractor = findIncompleteOwnExtractorNear(state, slot, worldX, worldY);
        if (extractor) return { ok: true, x: extractor.x, y: extractor.y };
    }
    return { ok: false, x: placement.x, y: placement.y };
}
