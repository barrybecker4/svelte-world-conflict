import type { LevelRevealState, ScenarioLevelConstraints } from '../types';
import type { ExplorationMap, MapEntityMarker, MapRegion } from '../../map/types';
import { levelDefinitionFor } from '../constraints/levelConstraints';
import { regionCenter } from '../../map/grid/gridCore';

export function depthForLevelId(
    constraints: ScenarioLevelConstraints,
    levelId: string
): number {
    const dungeonLevels = constraints.levels.filter((l) => l.kind === 'dungeon');
    const def = levelDefinitionFor(constraints, levelId);
    if (def.kind !== 'dungeon') return 0;
    const index = dungeonLevels.findIndex((l) => l.id === levelId);
    return index >= 0 ? -(index + 1) : -1;
}

export function revealedRoomIdsForSlot(revealState: LevelRevealState, slot: number): string[] {
    const key = String(slot);
    return revealState.revealedBySlot[key] ?? revealState.revealedRoomIds;
}

export function isRoomRevealed(revealState: LevelRevealState, roomId: string, slot?: number): boolean {
    if (slot != null) {
        return revealedRoomIdsForSlot(revealState, slot).includes(roomId);
    }
    return revealState.revealedRoomIds.includes(roomId);
}

export function entityMarkerPosition(
    region: MapRegion,
    index: number,
    total: number
): { x: number; y: number } {
    const c = regionCenter(region);
    const spread = (index - (total - 1) / 2) * 0.6;
    return { x: c.x + spread, y: c.y - 0.75 };
}

export function visibleEntityMarkersForRoom(
    map: ExplorationMap,
    roomId: string,
    slot: number
): MapEntityMarker[] {
    const explored = map.exploredBySlot[String(slot)] ?? [];
    if (!explored.includes(roomId)) return [];
    return (map.entityMarkers?.[roomId] ?? []).filter((m) => m.state !== 'hidden');
}

export function syncExploredFromReveal(map: ExplorationMap, revealState: LevelRevealState): void {
    for (const slotKey of Object.keys(map.exploredBySlot)) {
        map.exploredBySlot[slotKey] = [
            ...new Set([
                ...(map.exploredBySlot[slotKey] ?? []),
                ...(revealState.revealedBySlot[slotKey] ?? revealState.revealedRoomIds)
            ])
        ];
    }
}

export function connectionExists(map: ExplorationMap, from: string, to: string): boolean {
    return map.connections.some(
        (c) => (c.from === from && c.to === to) || (c.from === to && c.to === from)
    );
}

export function findAdjacentRooms(map: ExplorationMap, roomId: string): string[] {
    return map.connections
        .filter((c) => c.from === roomId || c.to === roomId)
        .map((c) => (c.from === roomId ? c.to : c.from));
}
