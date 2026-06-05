import type { ExplorationMap } from '../../types';
import {
    isIndoorMapAppearance,
    isSurfaceLocation,
    locationAppearance,
    shouldTreatAsIndoorLocation
} from '../../render/mapRegionAppearance';
import { isIndoorDungeonLocation } from './levelInternals';
import { currentMapLevelForSlot, locationMapLevel } from './levelStorage';

export function filterExploredByMapLevel(
    map: ExplorationMap,
    slot: number,
    explored: Set<string>
): Set<string> {
    if (map.blueprintLevelId) {
        const filtered = new Set<string>();
        for (const id of explored) {
            if (map.locations[id]) filtered.add(id);
        }
        const currentId = map.positions[String(slot)];
        if (currentId) filtered.add(currentId);
        return filtered;
    }

    const level = currentMapLevelForSlot(map, slot);
    const currentId = map.positions[String(slot)];
    const currentIsIndoor =
        currentId !== undefined && isIndoorDungeonLocation(map, currentId);

    const filtered = new Set<string>();
    for (const id of explored) {
        if (locationMapLevel(map, id) !== level) continue;
        if (!currentIsIndoor) {
            if (isIndoorMapAppearance(locationAppearance(map, id))) continue;
            if (shouldTreatAsIndoorLocation(map, id)) continue;
        }
        filtered.add(id);
    }

    if (currentId) {
        for (const conn of map.connections) {
            const neighbor =
                conn.from === currentId ? conn.to : conn.to === currentId ? conn.from : undefined;
            if (!neighbor || !explored.has(neighbor) || filtered.has(neighbor)) continue;
            const neighborLevel = locationMapLevel(map, neighbor);
            if (!currentIsIndoor) {
                if (isIndoorMapAppearance(locationAppearance(map, neighbor))) continue;
                if (shouldTreatAsIndoorLocation(map, neighbor)) continue;
                if (neighborLevel < level) continue;
            } else if (
                neighborLevel >= 0 &&
                level < 0 &&
                isSurfaceLocation(map, neighbor)
            ) {
                continue;
            }
            filtered.add(neighbor);
        }
    }

    return filtered;
}
