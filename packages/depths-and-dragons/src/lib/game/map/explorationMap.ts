import type {
    ExplorationMap,
    GameRecord,
    MapConnection,
    MapLandmark,
    MapLocation,
    MapRegion,
    MapRegionAppearance,
    Scenario
} from '../types';
import type { MapUpdate } from '../bookkeeping/bookkeeping';
import { ensurePartyLayout } from '../party/partyMigration';
import {
    applyGridAfterMapUpdate,
    carveRegionForLocation,
    createEmptyGrid,
    ensureMapHasGrid,
    regionCenter,
    visibleTileIndicesForSlot
} from './explorationMapGrid';
import {
    connectionKey,
    graphOffset,
    resolveDiscoverConnectDirection,
    type MapDirection
} from './mapDirections';
import { landmarkMarkerPosition, mergeLandmarks } from './mapLandmarks';

export const GRID_STEP = 3;
export const MIN_NODE_DISTANCE = 1.0;

const BRANCH_DIRECTIONS: MapDirection[] = ['n', 'e', 's', 'w'];

export interface MapBounds {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
}

export function computeMapBounds(locations: MapLocation[], padding = 1.5): MapBounds {
    if (locations.length === 0) {
        return { minX: -1, maxX: 1, minY: -1, maxY: 1 };
    }
    const xs = locations.map((l) => l.x);
    const ys = locations.map((l) => l.y);
    return {
        minX: Math.min(...xs) - padding,
        maxX: Math.max(...xs) + padding,
        minY: Math.min(...ys) - padding,
        maxY: Math.max(...ys) + padding
    };
}

function locationDistance(a: Pick<MapLocation, 'x' | 'y'>, b: Pick<MapLocation, 'x' | 'y'>): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

export function createExplorationMap(
    memberSlots: number[],
    starting?: Scenario['startingLocation']
): ExplorationMap | undefined {
    if (!starting) return undefined;
    const loc: MapLocation = {
        id: starting.id,
        label: starting.label,
        x: starting.x ?? 0,
        y: starting.y ?? 0
    };
    const exploredBySlot: Record<string, string[]> = {};
    const positions: Record<string, string> = {};
    for (const slot of memberSlots) {
        const key = String(slot);
        exploredBySlot[key] = [loc.id];
        positions[key] = loc.id;
    }
    const map: ExplorationMap = {
        locations: { [loc.id]: loc },
        connections: [],
        positions,
        exploredBySlot,
        grid: createEmptyGrid(),
        regions: {}
    };
    carveRegionForLocation(map, loc.id);
    return map;
}

export function ensureExplorationMap(game: GameRecord, starting?: Scenario['startingLocation']): void {
    if (!game.dnd.explorationMap) {
        const slots = Object.keys(game.dnd.sheets)
            .map((k) => parseInt(k, 10))
            .filter((n) => !Number.isNaN(n));
        const map = createExplorationMap(slots, starting);
        if (map) game.dnd.explorationMap = map;
        return;
    }
    ensureMapHasGrid(game.dnd.explorationMap);
}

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

function countConnectionsFrom(map: ExplorationMap, locationId: string): number {
    return map.connections.filter((c) => c.from === locationId || c.to === locationId).length;
}

function autoPlaceLocation(
    map: ExplorationMap,
    connectFrom?: string,
    connectDirection?: MapDirection
): { x: number; y: number } {
    if (!connectFrom || !map.locations[connectFrom]) {
        const xs = Object.values(map.locations).map((l) => l.x);
        const maxX = xs.length ? Math.max(...xs) : 0;
        return { x: maxX + GRID_STEP, y: 0 };
    }
    const anchor = map.locations[connectFrom]!;
    const dir =
        connectDirection ??
        BRANCH_DIRECTIONS[countConnectionsFrom(map, connectFrom) % BRANCH_DIRECTIONS.length]!;
    const offset = graphOffset(dir, GRID_STEP);
    return { x: anchor.x + offset.dx, y: anchor.y + offset.dy };
}

function collidesWithExisting(
    map: ExplorationMap,
    x: number,
    y: number,
    excludeId?: string
): boolean {
    for (const loc of Object.values(map.locations)) {
        if (excludeId && loc.id === excludeId) continue;
        if (locationDistance(loc, { x, y }) < MIN_NODE_DISTANCE) return true;
    }
    return false;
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

function nudgeLocationFree(
    loc: MapLocation,
    map: ExplorationMap,
    others: MapLocation[]
): void {
    const startX = loc.x;
    const startY = loc.y;
    for (let ring = 1; ring <= 12; ring++) {
        for (const side of BRANCH_DIRECTIONS) {
            const dir = graphOffset(side, GRID_STEP);
            const nx = startX + dir.dx * ring;
            const ny = startY + dir.dy * ring;
            const hits = others.some(
                (o) => o.id !== loc.id && locationDistance(o, { x: nx, y: ny }) < MIN_NODE_DISTANCE
            );
            if (!hits) {
                map.locations[loc.id] = { ...loc, x: nx, y: ny };
                loc.x = nx;
                loc.y = ny;
                return;
            }
        }
    }
}

/** Push apart nodes that share coordinates or sit too close. */
export function separateOverlappingLocations(map: ExplorationMap): void {
    const sorted = Object.values(map.locations).sort((a, b) => a.id.localeCompare(b.id));
    for (let i = 0; i < sorted.length; i++) {
        const loc = sorted[i]!;
        const others = sorted.slice(0, i);
        const tooClose = others.some(
            (o) => locationDistance(o, loc) < MIN_NODE_DISTANCE
        );
        if (tooClose) {
            nudgeLocationFree(loc, map, sorted);
        }
    }
}

function markExplored(map: ExplorationMap, slotKey: string, locationId: string): void {
    if (!map.locations[locationId]) return;
    const list = map.exploredBySlot[slotKey] ?? [];
    if (!list.includes(locationId)) {
        map.exploredBySlot[slotKey] = [...list, locationId];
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
            update.move?.length ||
            update.doorStates?.length ||
            update.present?.length ||
            update.clearPresent?.length ||
            update.landmarks?.length
    );
}

export function applyMapUpdate(
    map: ExplorationMap,
    update: MapUpdate,
    witnessingSlots: number[]
): void {
    if (!hasMapUpdateContent(update)) return;

    for (const entry of update.discover ?? []) {
        const id = entry.id.trim();
        if (!id) continue;
        if (!map.locations[id]) {
            const pos = resolveDiscoverPosition(map, entry, id);
            map.locations[id] = { id, label: entry.label.trim() || id, x: pos.x, y: pos.y };
        } else if (entry.label.trim()) {
            map.locations[id]!.label = entry.label.trim();
        }
        if (entry.connectFrom) {
            addConnection(map, entry.connectFrom, id);
            for (const slot of witnessingSlots) {
                markExplored(map, String(slot), entry.connectFrom);
            }
        }
        if (entry.appearance) {
            if (!map.regionAppearance) map.regionAppearance = {};
            map.regionAppearance[id] = entry.appearance;
        }
        for (const slot of witnessingSlots) {
            markExplored(map, String(slot), id);
        }
    }

    for (const move of update.move ?? []) {
        const slotKey = move.slot;
        const locationId = move.locationId.trim();
        if (!map.locations[locationId]) continue;
        map.positions[slotKey] = locationId;
        markExplored(map, slotKey, locationId);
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
    return new Set(map.exploredBySlot[String(slot)] ?? []);
}

export function visibleConnectionsForSlot(map: ExplorationMap, slot: number): MapConnection[] {
    const explored = exploredLocationIdsForSlot(map, slot);
    return map.connections.filter((c) => explored.has(c.from) && explored.has(c.to));
}

export interface MapViewForSlot {
    locations: MapLocation[];
    connections: MapConnection[];
    positions: Array<{ slot: number; locationId: string; name: string; color: string }>;
    regions: Record<string, MapRegion>;
    visibleTiles: Set<number>;
    playerTilePositions: Array<{
        slot: number;
        x: number;
        y: number;
        name: string;
        color: string;
        isSelf: boolean;
    }>;
    creatureMarkers: Array<{
        x: number;
        y: number;
        label: string;
        count: number;
    }>;
    doorMarkers: Array<{
        x: number;
        y: number;
        open: boolean;
    }>;
    landmarkMarkers: Array<{
        x: number;
        y: number;
        kind: MapLandmark['kind'];
    }>;
    regionAppearance: Record<string, MapRegionAppearance>;
}

export function buildMapViewForSlot(
    map: ExplorationMap,
    slot: number,
    sheets: GameRecord['dnd']['sheets'],
    players: GameRecord['players']
): MapViewForSlot {
    const explored = exploredLocationIdsForSlot(map, slot);
    const locations = [...explored]
        .map((id) => map.locations[id])
        .filter((l): l is MapLocation => Boolean(l));

    const positions: MapViewForSlot['positions'] = [];
    for (const [slotKey, locationId] of Object.entries(map.positions)) {
        if (!explored.has(locationId)) continue;
        const s = parseInt(slotKey, 10);
        if (Number.isNaN(s)) continue;
        const sheet = sheets[slotKey];
        const player = players[s];
        positions.push({
            slot: s,
            locationId,
            name: sheet?.name ?? `Player ${s}`,
            color: player?.color ?? '#fbbf24'
        });
    }

    ensureMapHasGrid(map);
    const regions = map.regions ?? {};
    const visibleTiles = visibleTileIndicesForSlot(map, slot);
    const playerTilePositions: MapViewForSlot['playerTilePositions'] = [];
    for (const p of positions) {
        const region = regions[p.locationId];
        if (!region) continue;
        const c = regionCenter(region);
        playerTilePositions.push({
            slot: p.slot,
            x: c.x,
            y: c.y,
            name: p.name,
            color: p.color,
            isSelf: p.slot === slot
        });
    }

    const creatureMarkers: MapViewForSlot['creatureMarkers'] = [];
    for (const loc of locations) {
        const presences = map.presences?.[loc.id] ?? [];
        if (presences.length === 0) continue;
        const region = regions[loc.id];
        if (!region) continue;
        const c = regionCenter(region);
        presences.forEach((p, i) => {
            const spread = (i - (presences.length - 1) / 2) * 0.55;
            creatureMarkers.push({
                x: c.x + spread,
                y: c.y + 0.85,
                label: p.label,
                count: p.count
            });
        });
    }

    const doorMarkers: MapViewForSlot['doorMarkers'] = [];
    const visibleConns = visibleConnectionsForSlot(map, slot);
    for (const conn of visibleConns) {
        const key = connectionKey(conn.from, conn.to);
        const tile = map.doorTiles?.[key];
        if (tile) {
            doorMarkers.push({ x: tile.x, y: tile.y, open: conn.doorOpen === true });
        }
    }

    const landmarkMarkers: MapViewForSlot['landmarkMarkers'] = [];
    for (const loc of locations) {
        const lms = map.landmarks?.[loc.id] ?? [];
        const region = regions[loc.id];
        if (!region || lms.length === 0) continue;
        for (const lm of lms) {
            if (lm.kind === 'ravine' || lm.kind === 'water') continue;
            const pos = landmarkMarkerPosition(region, lm.kind);
            landmarkMarkers.push({ x: pos.x, y: pos.y, kind: lm.kind });
        }
    }

    const regionAppearance: Record<string, MapRegionAppearance> = {};
    for (const loc of locations) {
        const app = map.regionAppearance?.[loc.id];
        if (app) regionAppearance[loc.id] = app;
    }

    return {
        locations,
        connections: visibleConns,
        positions,
        regions,
        visibleTiles,
        playerTilePositions,
        creatureMarkers,
        doorMarkers,
        landmarkMarkers,
        regionAppearance
    };
}
