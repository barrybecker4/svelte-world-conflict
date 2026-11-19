import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { resolveRallyPoint } from '#lib/game/simulation/economy/factorySpawn.js';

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
