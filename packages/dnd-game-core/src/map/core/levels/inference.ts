import type { ExplorationMap } from '../../types';
import type { MapUpdate } from '../../../bookkeeping/schema';
import {
    isIndoorMapAppearance,
    isOutdoorLocation,
    locationAppearance,
    shouldTreatAsIndoorLocation
} from '../../render/mapRegionAppearance';
import {
    childAppearanceForLevel,
    hasStairsLandmark,
    indoorLevelBelowSurfaceParent
} from './levelInternals';
import { locationMapLevel, setLocationMapLevel } from './levelStorage';

function levelFromDelta(
    parentLevel: number,
    levelDelta: NonNullable<NonNullable<MapUpdate['discover']>[number]['levelDelta']>
): number {
    if (levelDelta === 'up') return parentLevel + 1;
    if (levelDelta === 'down') return parentLevel - 1;
    return parentLevel;
}

function inferLevelFromConnections(map: ExplorationMap, locationId: string): number | undefined {
    for (const conn of map.connections) {
        const parentId =
            conn.from === locationId ? conn.to : conn.to === locationId ? conn.from : undefined;
        if (!parentId) continue;
        const parentLevel = map.locationLevels?.[parentId];
        if (parentLevel === undefined) continue;
        const childAppearance = locationAppearance(map, locationId);
        if (indoorLevelBelowSurfaceParent(map, parentId, childAppearance, locationId)) {
            return parentLevel - 1;
        }
        if (
            hasStairsLandmark(map, parentId) &&
            (isIndoorMapAppearance(childAppearance) || shouldTreatAsIndoorLocation(map, locationId))
        ) {
            return parentLevel - 1;
        }
    }
    return undefined;
}

export function inferLevelForDiscover(
    map: ExplorationMap,
    entry: NonNullable<MapUpdate['discover']>[number]
): number {
    const connectFrom = entry.connectFrom?.trim();
    if (!connectFrom || !map.locations[connectFrom]) return 0;

    const parentLevel = locationMapLevel(map, connectFrom);
    if (entry.levelDelta) {
        return levelFromDelta(parentLevel, entry.levelDelta);
    }

    const childAppearance = childAppearanceForLevel(map, entry);

    if (indoorLevelBelowSurfaceParent(map, connectFrom, childAppearance, entry.id.trim())) {
        return parentLevel - 1;
    }

    if (hasStairsLandmark(map, connectFrom) && isIndoorMapAppearance(childAppearance)) {
        return parentLevel - 1;
    }

    if (isOutdoorLocation(map, connectFrom) && childAppearance === 'outdoor') {
        return parentLevel;
    }

    return parentLevel;
}

export function ensureLocationLevel(map: ExplorationMap, locationId: string): void {
    if (map.locationLevels?.[locationId] !== undefined) return;
    const inferred = inferLevelFromConnections(map, locationId);
    if (inferred !== undefined) {
        setLocationMapLevel(map, locationId, inferred);
    }
}
