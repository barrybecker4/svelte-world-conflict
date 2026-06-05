import type { ExplorationMap } from '../../types';
import type { MapUpdate } from '../../../bookkeeping/schema';
import {
    isIndoorMapAppearance,
    isOutdoorLocation,
    locationAppearance,
    shouldTreatAsIndoorLocation
} from '../../render/mapRegionAppearance';
import {
    ASCEND_PATTERN,
    DESCEND_PATTERN,
    childAppearanceForLevel,
    hasStairsLandmark,
    indoorLevelBelowSurfaceParent,
    inferIndoorFromScene,
    isSurfaceMapAppearance
} from './levelInternals';
import { locationMapLevel, setLocationMapLevel } from './levelStorage';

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
    entry: NonNullable<MapUpdate['discover']>[number],
    contextText = ''
): number {
    const connectFrom = entry.connectFrom?.trim();
    if (!connectFrom || !map.locations[connectFrom]) return 0;

    const parentLevel = locationMapLevel(map, connectFrom);
    const combined = `${entry.label} ${contextText}`;
    const childAppearance = childAppearanceForLevel(map, entry, contextText);

    if (ASCEND_PATTERN.test(combined)) return parentLevel + 1;
    if (DESCEND_PATTERN.test(combined)) return parentLevel - 1;

    if (
        parentLevel < 0 &&
        (childAppearance === 'outdoor' || isSurfaceMapAppearance(childAppearance)) &&
        (hasStairsLandmark(map, connectFrom) ||
            /\b(?:town|village|square|grove|market|ravine|surface)\b/i.test(entry.label))
    ) {
        return 0;
    }

    if (indoorLevelBelowSurfaceParent(map, connectFrom, childAppearance, entry.id.trim())) {
        return parentLevel - 1;
    }

    if (hasStairsLandmark(map, connectFrom) && (isIndoorMapAppearance(childAppearance) || inferIndoorFromScene(combined))) {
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
