import type { ExplorationMap } from '../../types';
import {
    isIndoorMapAppearance,
    isOutdoorLocation,
    isSurfaceLocation,
    locationAppearance,
    shouldTreatAsIndoorLocation
} from '../../render/mapRegionAppearance';
import {
    hasStairsLandmark,
    hopsFromSurface,
    indoorLevelBelowSurfaceParent,
    isIndoorDungeonLocation
} from './levelInternals';
import { locationMapLevel } from './levelStorage';

/** Backfill levels for saves created before map levels existed. */
export function backfillLocationLevels(map: ExplorationMap): void {
    if (!map.locationLevels) map.locationLevels = {};

    for (const id of Object.keys(map.locations)) {
        if (map.locationLevels[id] !== undefined) continue;
        if (isSurfaceLocation(map, id)) map.locationLevels[id] = 0;
    }

    let changed = true;
    while (changed) {
        changed = false;
        for (const conn of map.connections) {
            for (const [parentId, childId] of [
                [conn.from, conn.to],
                [conn.to, conn.from]
            ] as const) {
                const parentLevel = map.locationLevels[parentId];
                if (parentLevel === undefined || map.locationLevels[childId] !== undefined) {
                    continue;
                }
                const childAppearance = locationAppearance(map, childId);
                if (isSurfaceLocation(map, childId)) {
                    map.locationLevels[childId] = parentLevel < 0 ? parentLevel + 1 : 0;
                } else if (indoorLevelBelowSurfaceParent(map, parentId, childAppearance, childId)) {
                    map.locationLevels[childId] = parentLevel - 1;
                } else if (isOutdoorLocation(map, parentId) && isOutdoorLocation(map, childId)) {
                    map.locationLevels[childId] = parentLevel;
                } else if (
                    hasStairsLandmark(map, parentId) &&
                    (isIndoorMapAppearance(childAppearance) || shouldTreatAsIndoorLocation(map, childId))
                ) {
                    map.locationLevels[childId] = parentLevel - 1;
                } else {
                    map.locationLevels[childId] = parentLevel;
                }
                changed = true;
            }
        }
    }
}

/** Repair saves where a parent room was never added to exploredBySlot. */
export function backfillExploredBacktrack(map: ExplorationMap): void {
    const hops = hopsFromSurface(map, locationMapLevel);
    for (const [slotKey, exploredList] of Object.entries(map.exploredBySlot)) {
        const explored = new Set(exploredList);
        const currentId = map.positions[slotKey];
        if (!currentId || !explored.has(currentId)) continue;
        const currentHops = hops.get(currentId);
        if (currentHops === undefined) continue;

        let changed = false;
        for (const conn of map.connections) {
            const neighbor =
                conn.from === currentId ? conn.to : conn.to === currentId ? conn.from : undefined;
            if (!neighbor || explored.has(neighbor) || !map.locations[neighbor]) continue;
            if (!isIndoorDungeonLocation(map, currentId) || !isIndoorDungeonLocation(map, neighbor)) {
                continue;
            }
            const neighborHops = hops.get(neighbor);
            if (neighborHops === undefined || neighborHops >= currentHops) continue;
            explored.add(neighbor);
            changed = true;
        }
        if (changed) {
            map.exploredBySlot[slotKey] = [...explored];
        }
    }
}
