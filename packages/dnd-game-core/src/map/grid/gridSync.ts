import type { ExplorationMap } from '../types';
import type { MapUpdate } from '../../bookkeeping/schema';
import {
    inferConnectDirectionFromCoords,
    resolveDiscoverConnectDirection
} from '../directions/mapDirections';
import { carveLandmarksIntoRegion } from '../core/mapLandmarks';
import { carveDirectedConnection } from './gridCarving';
import { createEmptyGrid } from './gridCore';
import {
    carveRegionForLocation,
    inferDirectionBetweenRegions,
    recordDoorTile
} from './gridPlacement';

export function ensureGridForMap(map: ExplorationMap): void {
    if (!map.grid) map.grid = createEmptyGrid();
    if (!map.regions) map.regions = {};
}

export function syncGridToLocations(map: ExplorationMap): void {
    ensureGridForMap(map);
    const regions = map.regions!;
    const sorted = Object.keys(map.locations).sort();
    for (const id of sorted) {
        if (regions[id]) continue;
        const conn = map.connections.find((c) => c.to === id || c.from === id);
        const connectFrom =
            conn?.from === id ? conn.to : conn?.to === id ? conn.from : undefined;
        const parentLoc = connectFrom ? map.locations[connectFrom] : undefined;
        const childLoc = map.locations[id];
        const connectDirection =
            parentLoc && childLoc
                ? inferConnectDirectionFromCoords(parentLoc, childLoc)
                : undefined;
        carveRegionForLocation(map, id, connectFrom, connectDirection);
    }
    for (const conn of map.connections) {
        if (!regions[conn.from] || !regions[conn.to]) continue;
        const parentRegion = regions[conn.from]!;
        const childRegion = regions[conn.to]!;
        const dir = inferDirectionBetweenRegions(parentRegion, childRegion);
        const door = carveDirectedConnection(map.grid!, parentRegion, childRegion, dir);
        recordDoorTile(map, conn.from, conn.to, door.x, door.y);
    }
}

/** Build grid/regions from graph layout for saves that predate tiles. */
export function deriveGridFromGraph(map: ExplorationMap): void {
    ensureGridForMap(map);
    const ids = Object.keys(map.locations).sort();
    if (ids.length === 0) return;

    const regions = map.regions!;
    const first = ids[0]!;
    if (!regions[first]) {
        carveRegionForLocation(map, first);
    }

    const placed = new Set<string>([first]);
    let changed = true;
    while (changed) {
        changed = false;
        for (const conn of map.connections) {
            for (const [parentId, childId] of [
                [conn.from, conn.to],
                [conn.to, conn.from]
            ] as const) {
                if (!placed.has(parentId) || placed.has(childId)) continue;
                if (!map.locations[childId]) continue;
                const parentLoc = map.locations[parentId]!;
                const childLoc = map.locations[childId]!;
                const dir = inferConnectDirectionFromCoords(parentLoc, childLoc);
                carveRegionForLocation(map, childId, parentId, dir);
                placed.add(childId);
                changed = true;
            }
        }
        for (const id of ids) {
            if (!placed.has(id) && regions[first]) {
                carveRegionForLocation(map, id, first);
                placed.add(id);
                changed = true;
            }
        }
    }
    syncGridToLocations(map);
}

function applyLandmarksToGrid(map: ExplorationMap, locationIds?: string[]): void {
    if (!map.grid || !map.regions || !map.landmarks) return;
    const ids = locationIds ?? Object.keys(map.landmarks);
    for (const locId of ids) {
        const region = map.regions[locId];
        const landmarks = map.landmarks[locId];
        if (!region || !landmarks?.length) continue;
        carveLandmarksIntoRegion(map.grid, region, landmarks);
    }
}

export function applyGridAfterMapUpdate(map: ExplorationMap, update: MapUpdate): void {
    ensureGridForMap(map);
    const touchedLocations: string[] = [];
    for (const entry of update.discover ?? []) {
        const id = entry.id.trim();
        if (!id || !map.locations[id]) continue;
        if (entry.appearance) {
            if (!map.regionAppearance) map.regionAppearance = {};
            map.regionAppearance[id] = entry.appearance;
        }
        carveRegionForLocation(
            map,
            id,
            entry.connectFrom?.trim(),
            resolveDiscoverConnectDirection(entry)
        );
        touchedLocations.push(id);
    }
    for (const conn of map.connections) {
        if (!map.regions![conn.from] || !map.regions![conn.to]) continue;
        const parentRegion = map.regions![conn.from]!;
        const childRegion = map.regions![conn.to]!;
        const dir = inferDirectionBetweenRegions(parentRegion, childRegion);
        const door = carveDirectedConnection(map.grid!, parentRegion, childRegion, dir);
        recordDoorTile(map, conn.from, conn.to, door.x, door.y);
    }
    for (const entry of update.landmarks ?? []) {
        const locId = entry.locationId.trim();
        if (locId) touchedLocations.push(locId);
    }
    applyLandmarksToGrid(map, touchedLocations.length > 0 ? [...new Set(touchedLocations)] : undefined);
}

export function ensureMapHasGrid(map: ExplorationMap): void {
    const hadGrid = map.grid && map.regions && Object.keys(map.regions).length > 0;
    if (!hadGrid) {
        if (Object.keys(map.locations).length === 0) return;
        deriveGridFromGraph(map);
    } else {
        // Repair any locations that are missing regions (e.g. discover order issues
        // or move-only updates where the destination had no region carved yet).
        const regions = map.regions!;
        if (Object.keys(map.locations).some((id) => !regions[id])) {
            syncGridToLocations(map);
        }
    }
    applyLandmarksToGrid(map);
}
