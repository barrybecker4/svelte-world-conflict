import type { ExplorationMap } from '../types';
import type { MapUpdate } from '../bookkeeping/bookkeeping';
import {
    inferIndoorFromScene,
    isIndoorMapAppearance,
    isLateralOutdoorPassage,
    isOutdoorLocation,
    isSurfaceLocation,
    isSurfaceMapAppearance,
    locationAppearance,
    reconcileLocationAppearance,
    regionAppearanceForDiscover,
    shouldTreatAsIndoorLocation
} from './mapRegionAppearance';

const DESCEND_PATTERN =
    /\b(?:descend(?:s|ed|ing)?(?:\s+(?:to|into))?\s+(?:the\s+)?bottom|below|beneath|deeper|into\s+the\s+(?:sunless\s+)?citadel|into\s+the\s+d(?:ark|epths)|down\s+the\s+(?:worn\s+)?stairs?|underground|into\s+darkness|bottom\s+of\s+the\s+ravine)\b/i;
const ASCEND_PATTERN =
    /\b(?:ascend(?:s|ed|ing)?|climb(?:s|ed|ing)?\s+up|up\s+the\s+stairs?|back\s+to\s+(?:the\s+)?surface|emerge(?:s|d)?\s+(?:into|onto|from))\b/i;

export { isOutdoorLocation } from './mapRegionAppearance';

export function locationMapLevel(map: ExplorationMap, locationId: string): number {
    const stored = map.locationLevels?.[locationId];
    if (stored !== undefined) return stored;
    return isOutdoorLocation(map, locationId) ? 0 : 0;
}

export function currentMapLevelForSlot(map: ExplorationMap, slot: number): number {
    const locId = map.positions[String(slot)];
    if (!locId) return 0;
    return locationMapLevel(map, locId);
}

function hasStairsLandmark(map: ExplorationMap, locationId: string): boolean {
    return map.landmarks?.[locationId]?.some((lm) => lm.kind === 'stairs') ?? false;
}

function childAppearanceForLevel(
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

function indoorLevelBelowSurfaceParent(
    map: ExplorationMap,
    parentId: string,
    childAppearance: ReturnType<typeof locationAppearance>,
    childId?: string
): boolean {
    if (childId && shouldTreatAsIndoorLocation(map, childId)) return isSurfaceLocation(map, parentId);
    return isSurfaceLocation(map, parentId) && isIndoorMapAppearance(childAppearance);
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

export function setLocationMapLevel(map: ExplorationMap, locationId: string, level: number): void {
    if (!map.locationLevels) map.locationLevels = {};
    map.locationLevels[locationId] = level;
}

export function ensureStartingMapLevel(map: ExplorationMap, startingId: string): void {
    setLocationMapLevel(map, startingId, 0);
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

/** Correct indoor rooms that were left on the same level as a surface parent. */
function connectsViaStairsBetween(map: ExplorationMap, a: string, b: string): boolean {
    for (const conn of map.connections) {
        const linked =
            (conn.from === a && conn.to === b) || (conn.from === b && conn.to === a);
        if (!linked) continue;
        if (hasStairsLandmark(map, a) || hasStairsLandmark(map, b)) return true;
    }
    return false;
}

/** Keep lateral dungeon links on one floor when levels were mis-assigned. */
function reconcileAdjacentIndoorLevels(map: ExplorationMap): void {
    for (const conn of map.connections) {
        const a = conn.from;
        const b = conn.to;
        const la = map.locationLevels?.[a];
        const lb = map.locationLevels?.[b];
        if (la === undefined || lb === undefined || la === lb) continue;
        if (connectsViaStairsBetween(map, a, b)) continue;
        if (
            shouldTreatAsIndoorLocation(map, a) &&
            shouldTreatAsIndoorLocation(map, b) &&
            Math.abs(la - lb) === 1
        ) {
            const level = Math.min(la, lb);
            setLocationMapLevel(map, a, level);
            setLocationMapLevel(map, b, level);
        }
    }
}

export function reconcileLocationLevels(map: ExplorationMap): void {
    reconcileLocationAppearance(map);
    backfillLocationLevels(map);
    for (const conn of map.connections) {
        for (const [surfaceId, indoorId] of [
            [conn.from, conn.to],
            [conn.to, conn.from]
        ] as const) {
            if (!isSurfaceLocation(map, surfaceId)) continue;
            const indoorLevelStored = map.locationLevels?.[indoorId];
            const indoorAppearance = map.regionAppearance?.[indoorId];
            const labelAndId = `${map.locations[indoorId]?.label ?? ''} ${indoorId}`;
            const looksLikeLateralPassage = /\b(?:passage|thicket|meadow|grove)\b/i.test(labelAndId);
            const candidate =
                shouldTreatAsIndoorLocation(map, indoorId) ||
                isIndoorMapAppearance(locationAppearance(map, indoorId)) ||
                (hasStairsLandmark(map, surfaceId) &&
                    indoorAppearance === 'outdoor' &&
                    !looksLikeLateralPassage) ||
                (indoorLevelStored !== undefined &&
                    indoorLevelStored < (map.locationLevels?.[surfaceId] ?? 0) &&
                    !looksLikeLateralPassage);
            if (!candidate) continue;
            const surfaceLevel = map.locationLevels?.[surfaceId] ?? 0;
            const indoorLevel = map.locationLevels?.[indoorId];
            if (indoorLevel === undefined || indoorLevel >= surfaceLevel) {
                setLocationMapLevel(map, indoorId, surfaceLevel - 1);
            }
        }
    }
    for (const id of Object.keys(map.locations)) {
        const loc = map.locations[id];
        if (!loc || !isLateralOutdoorPassage(loc.label, id)) continue;
        const level = map.locationLevels?.[id];
        if (level !== undefined && level < 0 && !connectsViaStairs(map, id)) {
            setLocationMapLevel(map, id, 0);
        }
    }
    // Repair previously-corrupted directional passages that were left at surface
    // while connected indoor neighbors are below ground.
    for (const conn of map.connections) {
        for (const [neighborId, passageId] of [
            [conn.from, conn.to],
            [conn.to, conn.from]
        ] as const) {
            const passage = map.locations[passageId];
            if (!passage || !isLateralOutdoorPassage(passage.label, passageId)) continue;
            const neighborLevel = map.locationLevels?.[neighborId];
            const passageLevel = map.locationLevels?.[passageId];
            if (
                neighborLevel !== undefined &&
                neighborLevel < 0 &&
                (passageLevel === undefined || passageLevel >= 0)
            ) {
                setLocationMapLevel(map, passageId, neighborLevel);
            }
        }
    }
    reconcileAdjacentIndoorLevels(map);
}

function connectsViaStairs(map: ExplorationMap, locationId: string): boolean {
    for (const conn of map.connections) {
        const parentId =
            conn.from === locationId ? conn.to : conn.to === locationId ? conn.from : undefined;
        if (!parentId) continue;
        if (hasStairsLandmark(map, parentId) || hasStairsLandmark(map, locationId)) return true;
    }
    return false;
}

export function ensureLocationLevel(map: ExplorationMap, locationId: string): void {
    if (map.locationLevels?.[locationId] !== undefined) return;
    const inferred = inferLevelFromConnections(map, locationId);
    if (inferred !== undefined) {
        setLocationMapLevel(map, locationId, inferred);
    }
}

function surfaceSeedLocationIds(map: ExplorationMap): string[] {
    return Object.keys(map.locations).filter(
        (id) =>
            isSurfaceLocation(map, id) ||
            (locationMapLevel(map, id) >= 0 && isOutdoorLocation(map, id))
    );
}

function hopsFromSurface(map: ExplorationMap): Map<string, number> {
    const dist = new Map<string, number>();
    const queue: string[] = [];
    for (const id of surfaceSeedLocationIds(map)) {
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

function isIndoorDungeonLocation(map: ExplorationMap, locationId: string): boolean {
    return (
        isIndoorMapAppearance(locationAppearance(map, locationId)) ||
        shouldTreatAsIndoorLocation(map, locationId)
    );
}

/** Repair saves where a parent room was never added to exploredBySlot. */
export function backfillExploredBacktrack(map: ExplorationMap): void {
    const hops = hopsFromSurface(map);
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
