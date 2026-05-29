import type {
    ExplorationMap,
    GameRecord,
    MapConnection,
    MapLandmark
} from '../types';
import type { MapUpdate } from '../bookkeeping/bookkeeping';
import { ensurePartyLayout } from '../party/partyMigration';
import {
    applyGridAfterMapUpdate,
    carveRegionForLocation,
    ensureMapHasGrid
} from './explorationMapGrid';
import {
    hasMovementLanguage,
    inferTravelDirection,
    resolveDiscoverConnectDirection,
    type MapDirection
} from './mapDirections';
import { mergeLandmarks } from './mapLandmarks';
import { regionAppearanceForDiscover, isOutdoorLocation, inferIndoorFromScene } from './mapRegionAppearance';
import {
    ensureLocationLevel,
    filterExploredByMapLevel,
    inferLevelForDiscover,
    reconcileLocationLevels,
    setLocationMapLevel
} from './mapLevels';
import {
    autoPlaceLocation,
    collidesWithExisting,
    separateOverlappingLocations
} from './explorationMapLayout';
import { prepareExplorationMapForRender } from './explorationMap';

function connectionExists(connections: MapConnection[], a: string, b: string): boolean {
    return connections.some(
        (c) => (c.from === a && c.to === b) || (c.from === b && c.to === a)
    );
}

function addConnection(map: ExplorationMap, from: string, to: string): void {
    if (!map.locations[from] || !map.locations[to]) return;
    if (connectionExists(map.connections, from, to)) return;
    map.connections.push({ from, to });
}

function isJunkExplicitCoords(
    map: ExplorationMap,
    x: number,
    y: number,
    excludeId: string
): boolean {
    if (x === 0 && y === 0) {
        const others = Object.values(map.locations).filter((l) => l.id !== excludeId);
        if (others.length > 0) return true;
    }
    return collidesWithExisting(map, x, y, excludeId);
}

function resolveDiscoverPosition(
    map: ExplorationMap,
    entry: {
        x?: number;
        y?: number;
        connectFrom?: string;
        connectDirection?: MapDirection;
        label?: string;
    },
    locationId: string
): { x: number; y: number } {
    const connectFrom = entry.connectFrom?.trim();
    if (connectFrom) {
        return autoPlaceLocation(map, connectFrom, resolveDiscoverConnectDirection(entry));
    }
    const hasCoords = entry.x !== undefined && entry.y !== undefined;
    if (hasCoords && !isJunkExplicitCoords(map, entry.x!, entry.y!, locationId)) {
        return { x: entry.x!, y: entry.y! };
    }
    return autoPlaceLocation(map, connectFrom);
}

function markExplored(map: ExplorationMap, slotKey: string, locationId: string): void {
    if (!map.locations[locationId]) return;
    const list = map.exploredBySlot[slotKey] ?? [];
    if (!list.includes(locationId)) {
        map.exploredBySlot[slotKey] = [...list, locationId];
    }
}

function connectionNeighbors(map: ExplorationMap, locationId: string): string[] {
    const out: string[] = [];
    for (const conn of map.connections) {
        if (conn.from === locationId) out.push(conn.to);
        else if (conn.to === locationId) out.push(conn.from);
    }
    return out;
}

function markExploredAlongPath(
    map: ExplorationMap,
    slotKey: string,
    fromId: string | undefined,
    toId: string
): void {
    markExplored(map, slotKey, toId);
    if (!fromId || fromId === toId) return;

    const prev = new Map<string, string>();
    const queue = [fromId];
    const visited = new Set<string>([fromId]);
    let found = false;
    while (queue.length > 0) {
        const cur = queue.shift()!;
        if (cur === toId) {
            found = true;
            break;
        }
        for (const next of connectionNeighbors(map, cur)) {
            if (visited.has(next)) continue;
            visited.add(next);
            prev.set(next, cur);
            queue.push(next);
        }
    }

    let step: string | undefined = found ? toId : fromId;
    while (step) {
        markExplored(map, slotKey, step);
        step = step === fromId ? undefined : prev.get(step);
    }
}

export function slotsWitnessingThread(game: GameRecord, threadId: string): number[] {
    ensurePartyLayout(game.dnd);
    const group = game.dnd.party!.groups.find((g) => g.threadId === threadId);
    if (group) return group.memberSlots;
    return Object.keys(game.dnd.sheets)
        .map((k) => parseInt(k, 10))
        .filter((n) => !Number.isNaN(n));
}

export function hasMapUpdateContent(update: MapUpdate | undefined): update is MapUpdate {
    if (!update) return false;
    return Boolean(
        update.discover?.length ||
            update.reveal?.length ||
            update.move?.length ||
            update.doorStates?.length ||
            update.present?.length ||
            update.clearPresent?.length ||
            update.landmarks?.length ||
            update.entityStates?.length ||
            update.levelTransition
    );
}

export function applyMapUpdate(
    map: ExplorationMap,
    update: MapUpdate,
    witnessingSlots: number[],
    sceneContext = ''
): void {
    if (!hasMapUpdateContent(update)) return;

    const moveTargets = new Set((update.move ?? []).map((m) => m.locationId.trim()).filter(Boolean));
    const levelContext = [
        sceneContext,
        ...(update.discover ?? []).map((d) => d.label),
        ...(update.landmarks ?? []).map((l) => l.kind)
    ]
        .filter(Boolean)
        .join('\n');
    const travelDirection = sceneContext ? inferTravelDirection(sceneContext) : undefined;
    const sceneHasMovement = sceneContext ? hasMovementLanguage(sceneContext) : false;

    if (update.discover && travelDirection) {
        for (const entry of update.discover) {
            const corrected = resolveDiscoverConnectDirection({
                label: entry.label,
                connectDirection: entry.connectDirection,
                travelDirection,
                hasMovement: sceneHasMovement
            });
            if (corrected && corrected !== entry.connectDirection) {
                entry.connectDirection = corrected;
            }
        }
    }

    for (const entry of update.discover ?? []) {
        const id = entry.id.trim();
        if (!id) continue;
        if (!map.locations[id]) {
            const pos = resolveDiscoverPosition(map, entry, id);
            map.locations[id] = { id, label: entry.label.trim() || id, x: pos.x, y: pos.y };
            setLocationMapLevel(map, id, inferLevelForDiscover(map, entry, levelContext));
        } else if (entry.label.trim()) {
            map.locations[id]!.label = entry.label.trim();
            reconcileLocationLevels(map);
        }
        if (entry.connectFrom) {
            addConnection(map, entry.connectFrom, id);
        }
        const appearance = regionAppearanceForDiscover(
            entry.label,
            levelContext,
            entry.appearance,
            {
                parentOutdoor:
                    entry.connectFrom &&
                    map.locations[entry.connectFrom.trim()] &&
                    isOutdoorLocation(map, entry.connectFrom.trim()) &&
                    !inferIndoorFromScene(levelContext)
            }
        );
        if (appearance !== 'dungeon') {
            if (!map.regionAppearance) map.regionAppearance = {};
            map.regionAppearance[id] = appearance;
        } else if (entry.appearance) {
            if (!map.regionAppearance) map.regionAppearance = {};
            map.regionAppearance[id] = entry.appearance;
        }
        if (moveTargets.has(id)) {
            for (const slot of witnessingSlots) {
                markExplored(map, String(slot), id);
                const parentId = entry.connectFrom?.trim();
                if (parentId) markExplored(map, String(slot), parentId);
            }
        }
    }

    for (const move of update.move ?? []) {
        const slotKey = move.slot;
        const locationId = move.locationId.trim();
        if (!map.locations[locationId]) continue;
        const previousId = map.positions[slotKey];
        ensureLocationLevel(map, locationId);
        markExploredAlongPath(map, slotKey, previousId, locationId);
        map.positions[slotKey] = locationId;
    }

    for (const door of update.doorStates ?? []) {
        const from = door.from.trim();
        const to = door.to.trim();
        for (const conn of map.connections) {
            if (
                (conn.from === from && conn.to === to) ||
                (conn.from === to && conn.to === from)
            ) {
                conn.doorOpen = door.open;
            }
        }
    }

    if (!map.presences) map.presences = {};
    for (const id of update.clearPresent ?? []) {
        const key = id.trim();
        if (!key) continue;
        for (const locId of Object.keys(map.presences)) {
            map.presences[locId] = (map.presences[locId] ?? []).filter((p) => p.entityId !== key);
            if (map.presences[locId]!.length === 0) delete map.presences[locId];
        }
    }
    for (const entry of update.present ?? []) {
        const locId = entry.locationId.trim();
        const entityId = entry.entityId.trim();
        if (!locId || !entityId || !map.locations[locId]) continue;
        const count = Math.max(1, entry.count ?? 1);
        const list = map.presences[locId] ?? [];
        const idx = list.findIndex((p) => p.entityId === entityId);
        const row = { entityId, label: entry.label.trim() || entityId, count };
        if (idx >= 0) list[idx] = row;
        else list.push(row);
        map.presences[locId] = list;
    }

    if (update.landmarks?.length) {
        if (!map.landmarks) map.landmarks = {};
        for (const entry of update.landmarks) {
            const locId = entry.locationId.trim();
            if (!locId || !map.locations[locId]) continue;
            const row: MapLandmark = { kind: entry.kind };
            if (entry.orientation) row.orientation = entry.orientation;
            map.landmarks[locId] = mergeLandmarks(map.landmarks[locId] ?? [], [row]);
        }
    }

    separateOverlappingLocations(map);
    applyGridAfterMapUpdate(map, update);
    prepareExplorationMapForRender(map);
}

/** Union explored regions across slots (e.g. when the party regroups). */
export function shareExplorationAmongSlots(map: ExplorationMap, slotKeys: string[]): void {
    const union = new Set<string>();
    for (const key of slotKeys) {
        for (const locId of map.exploredBySlot[key] ?? []) {
            union.add(locId);
        }
    }
    if (union.size === 0) return;
    const shared = [...union];
    for (const key of slotKeys) {
        map.exploredBySlot[key] = [...new Set([...(map.exploredBySlot[key] ?? []), ...shared])];
    }
}

export function exploredLocationIdsForSlot(map: ExplorationMap, slot: number): Set<string> {
    const explored = new Set(map.exploredBySlot[String(slot)] ?? []);
    const filtered = filterExploredByMapLevel(map, slot, explored);
    const currentId = map.positions[String(slot)];
    if (currentId) {
        filtered.add(currentId);
    }
    return filtered;
}

export function visibleConnectionsForSlot(map: ExplorationMap, slot: number): MapConnection[] {
    const explored = exploredLocationIdsForSlot(map, slot);
    return map.connections.filter((c) => explored.has(c.from) && explored.has(c.to));
}
