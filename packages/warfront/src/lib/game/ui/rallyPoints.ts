import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import type { StructureState, WarfrontState } from '$lib/game/entities/gameTypes';

/** Explicit rally, or the same default spawn offset used when a factory has none set. */
export function resolveRallyPoint(structure: StructureState): { x: number; y: number } {
    if (structure.rallyX !== null && structure.rallyY !== null) {
        return { x: structure.rallyX, y: structure.rallyY };
    }
    const radius = STRUCTURE_TYPES[structure.type].radius;
    return { x: structure.x, y: structure.y + radius + 40 };
}

export interface RallyMarker {
    structureId: string;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
}

/** Rally lines to draw for the local player's currently selected factories. */
export function rallyMarkersForSelection(
    state: WarfrontState,
    selectedIds: Iterable<string>,
    localSlot: number | null
): RallyMarker[] {
    if (localSlot === null) return [];
    const markers: RallyMarker[] = [];
    for (const id of selectedIds) {
        const s = state.structures[id];
        if (!s || s.owner !== localSlot || !STRUCTURE_TYPES[s.type].isFactory) continue;
        const rally = resolveRallyPoint(s);
        markers.push({ structureId: id, fromX: s.x, fromY: s.y, toX: rally.x, toY: rally.y });
    }
    return markers;
}
