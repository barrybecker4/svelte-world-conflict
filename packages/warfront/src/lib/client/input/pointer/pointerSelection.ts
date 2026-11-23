import type { StructureTypeId } from '#lib/game/constants/structureTypes.js';
import type { UnitTypeId } from '#lib/game/constants/unitTypes.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { VisionGrid } from '#lib/game/simulation/map/vision.js';
import {
    pickAt,
    pickInRect,
    pickSameTypeInView,
    splitSelection
} from '#lib/client/input/selection/index.js';

export const DOUBLE_CLICK_MS = 500;

export interface CameraView {
    x: number;
    y: number;
    zoom: number;
}

export interface ClickSelectMemory {
    lastClickAt: number;
    lastClickId: string | null;
    lastClickUnitType: UnitTypeId | null;
    lastClickStructureType: StructureTypeId | null;
}

export type EmptyGroundResult =
    | { kind: 'clear' }
    | { kind: 'move' }
    | { kind: 'rally' }
    | { kind: 'select' };

/** World-space AABB of the current camera viewport. */
export function viewWorldBounds(
    camera: CameraView,
    viewWidth: number,
    viewHeight: number
): { minX: number; minY: number; maxX: number; maxY: number } {
    const halfW = viewWidth / 2 / camera.zoom;
    const halfH = viewHeight / 2 / camera.zoom;
    return {
        minX: camera.x - halfW,
        minY: camera.y - halfH,
        maxX: camera.x + halfW,
        maxY: camera.y + halfH
    };
}

export function applyLassoSelect(
    state: WarfrontState,
    selection: Set<string>,
    worldA: { x: number; y: number },
    worldB: { x: number; y: number },
    localSlot: number | null,
    shiftKey: boolean
): Set<string> {
    const ids = pickInRect(state, worldA.x, worldA.y, worldB.x, worldB.y, localSlot);
    const next = shiftKey ? new Set(selection) : new Set<string>();
    for (const id of ids) next.add(id);
    return next;
}

/**
 * Resolve a primary click on an entity (or empty after pendingEmpty cleared elsewhere).
 * Mutates `memory` timestamps for double-click same-type detection.
 */
export function applyClickSelect(
    state: WarfrontState,
    selection: Set<string>,
    worldX: number,
    worldY: number,
    localSlot: number | null,
    vision: VisionGrid | null,
    shiftKey: boolean,
    now: number,
    memory: ClickSelectMemory,
    camera: CameraView,
    viewWidth: number,
    viewHeight: number
): Set<string> {
    const picked = pickAt(state, worldX, worldY, localSlot, vision, shiftKey ? undefined : selection);
    const pickedUnit = picked?.kind === 'unit' ? state.units[picked.id] : undefined;
    const pickedStructure =
        picked?.kind === 'structure' ? state.structures[picked.id] : undefined;
    const isOwn = !!picked && picked.owner === localSlot;
    const isDouble =
        isOwn &&
        now - memory.lastClickAt < DOUBLE_CLICK_MS &&
        (memory.lastClickId === picked.id ||
            (picked.kind === 'unit' &&
                memory.lastClickUnitType !== null &&
                pickedUnit?.type === memory.lastClickUnitType) ||
            (picked.kind === 'structure' &&
                memory.lastClickStructureType !== null &&
                pickedStructure?.type === memory.lastClickStructureType));

    memory.lastClickAt = now;
    memory.lastClickId = picked?.id ?? null;
    memory.lastClickUnitType = isOwn && pickedUnit ? pickedUnit.type : null;
    memory.lastClickStructureType = isOwn && pickedStructure ? pickedStructure.type : null;

    if (!picked) {
        return shiftKey ? selection : new Set();
    }

    if (isDouble) {
        const bounds = viewWorldBounds(camera, viewWidth, viewHeight);
        const ids = pickSameTypeInView(
            state,
            picked.id,
            localSlot,
            bounds.minX,
            bounds.minY,
            bounds.maxX,
            bounds.maxY
        );
        return new Set(ids);
    }

    if (shiftKey) {
        const next = new Set(selection);
        if (next.has(picked.id)) next.delete(picked.id);
        else next.add(picked.id);
        return next;
    }
    return new Set([picked.id]);
}

/**
 * Empty-ground primary click after pointerup+click handshake.
 * Mouse: left-click deselects units (move orders go on right-click), as in most RTS games.
 * Touch/pen (no right-click): tap moves units.
 * Structures: primary click sets the rally point (trackpad friendly).
 * Double-click/tap within window deselects. Shift clears (queues only on secondary).
 */
export function emptyGroundIntent(
    state: WarfrontState,
    selection: Set<string>,
    shiftKey: boolean,
    now: number,
    lastEmptyMoveAt: number,
    pointerType: string
): EmptyGroundResult {
    if (shiftKey) return { kind: 'clear' };

    const { unitIds, structureIds } = splitSelection(state, selection);
    const hasUnits = unitIds.length > 0;
    const hasStructures = structureIds.length > 0;
    const isMouse = pointerType !== 'touch' && pointerType !== 'pen';

    if (isMouse && hasUnits) return { kind: 'clear' };

    if ((hasUnits || hasStructures) && now - lastEmptyMoveAt < DOUBLE_CLICK_MS) {
        return { kind: 'clear' };
    }
    if (hasUnits) return { kind: 'move' };
    if (hasStructures) return { kind: 'rally' };
    return { kind: 'select' };
}
