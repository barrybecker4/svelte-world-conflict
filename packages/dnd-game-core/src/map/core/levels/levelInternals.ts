import type { ExplorationMap } from '../../types';
import type { MapUpdate } from '../../../bookkeeping/schema';
import {
    inferIndoorFromScene,
    isIndoorMapAppearance,
    isOutdoorLocation,
    isSurfaceLocation,
    isSurfaceMapAppearance,
    locationAppearance,
    regionAppearanceForDiscover,
    shouldTreatAsIndoorLocation
} from '../../render/mapRegionAppearance';

export const DESCEND_PATTERN =
    /\b(?:descend(?:s|ed|ing)?(?:\s+(?:to|into))?\s+(?:the\s+)?bottom|below|beneath|deeper|into\s+the\s+(?:sunless\s+)?citadel|into\s+the\s+d(?:ark|epths)|down\s+the\s+(?:worn\s+)?stairs?|underground|into\s+darkness|bottom\s+of\s+the\s+ravine)\b/i;
export const ASCEND_PATTERN =
    /\b(?:ascend(?:s|ed|ing)?|climb(?:s|ed|ing)?\s+up|up\s+the\s+stairs?|back\s+to\s+(?:the\s+)?surface|emerge[sd]?\s+(?:into|onto|from))\b/i;

export function hasStairsLandmark(map: ExplorationMap, locationId: string): boolean {
    return map.landmarks?.[locationId]?.some((lm) => lm.kind === 'stairs') ?? false;
}

export function childAppearanceForLevel(
    map: ExplorationMap,
    entry: NonNullable<MapUpdate['discover']>[number],
    contextText: string
): ReturnType<typeof regionAppearanceForDiscover> {
    const connectFrom = entry.connectFrom?.trim();
    const parentOutdoor =
        connectFrom && map.locations[connectFrom] ? isOutdoorLocation(map, connectFrom) : false;
    return (
        entry.appearance ??
        regionAppearanceForDiscover(entry.label, contextText, undefined, { parentOutdoor })
    );
}

export function indoorLevelBelowSurfaceParent(
    map: ExplorationMap,
    parentId: string,
    childAppearance: ReturnType<typeof locationAppearance>,
    childId?: string
): boolean {
    if (childId && shouldTreatAsIndoorLocation(map, childId)) return isSurfaceLocation(map, parentId);
    return isSurfaceLocation(map, parentId) && isIndoorMapAppearance(childAppearance);
}

export function connectsViaStairsBetween(map: ExplorationMap, a: string, b: string): boolean {
    for (const conn of map.connections) {
        const linked =
            (conn.from === a && conn.to === b) || (conn.from === b && conn.to === a);
        if (!linked) continue;
        if (hasStairsLandmark(map, a) || hasStairsLandmark(map, b)) return true;
    }
    return false;
}

export function connectsViaStairs(map: ExplorationMap, locationId: string): boolean {
    for (const conn of map.connections) {
        const parentId =
            conn.from === locationId ? conn.to : conn.to === locationId ? conn.from : undefined;
        if (!parentId) continue;
        if (hasStairsLandmark(map, parentId) || hasStairsLandmark(map, locationId)) return true;
    }
    return false;
}

export function isIndoorDungeonLocation(map: ExplorationMap, locationId: string): boolean {
    return (
        isIndoorMapAppearance(locationAppearance(map, locationId)) ||
        shouldTreatAsIndoorLocation(map, locationId)
    );
}

export function surfaceSeedLocationIds(
    map: ExplorationMap,
    locationMapLevel: (map: ExplorationMap, locationId: string) => number
): string[] {
    return Object.keys(map.locations).filter(
        (id) =>
            isSurfaceLocation(map, id) ||
            (locationMapLevel(map, id) >= 0 && isOutdoorLocation(map, id))
    );
}

export function hopsFromSurface(
    map: ExplorationMap,
    locationMapLevel: (map: ExplorationMap, locationId: string) => number
): Map<string, number> {
    const dist = new Map<string, number>();
    const queue: string[] = [];
    for (const id of surfaceSeedLocationIds(map, locationMapLevel)) {
        dist.set(id, 0);
        queue.push(id);
    }
    if (queue.length === 0) {
        for (const id of Object.keys(map.locations)) {
            if (locationMapLevel(map, id) >= 0) {
                dist.set(id, 0);
                queue.push(id);
            }
        }
    }
    while (queue.length > 0) {
        const cur = queue.shift()!;
        const d = dist.get(cur)!;
        for (const conn of map.connections) {
            const next =
                conn.from === cur ? conn.to : conn.to === cur ? conn.from : undefined;
            if (!next || dist.has(next)) continue;
            dist.set(next, d + 1);
            queue.push(next);
        }
    }
    return dist;
}

export { isSurfaceMapAppearance, inferIndoorFromScene };
