import type { ExplorationMap, GameRecord, MapConnection, MapLocation, MapRegion, Scenario } from '../types';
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

export const GRID_STEP = 3;
export const MIN_NODE_DISTANCE = 1.0;

const DIRECTIONS: Array<{ dx: number; dy: number }> = [
    { dx: 0, dy: -GRID_STEP },
    { dx: GRID_STEP, dy: 0 },
    { dx: 0, dy: GRID_STEP },
    { dx: -GRID_STEP, dy: 0 }
];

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

function autoPlaceLocation(map: ExplorationMap, connectFrom?: string): { x: number; y: number } {
    if (!connectFrom || !map.locations[connectFrom]) {
        const xs = Object.values(map.locations).map((l) => l.x);
        const maxX = xs.length ? Math.max(...xs) : 0;
        return { x: maxX + GRID_STEP, y: 0 };
    }
    const anchor = map.locations[connectFrom]!;
    const n = countConnectionsFrom(map, connectFrom);
    const dir = DIRECTIONS[n % DIRECTIONS.length]!;
    return { x: anchor.x + dir.dx, y: anchor.y + dir.dy };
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
    entry: { x?: number; y?: number; connectFrom?: string },
    locationId: string
): { x: number; y: number } {
    const connectFrom = entry.connectFrom?.trim();
    if (connectFrom) {
        return autoPlaceLocation(map, connectFrom);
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
        for (const dir of DIRECTIONS) {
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

export function applyMapUpdate(
    map: ExplorationMap,
    update: MapUpdate,
    witnessingSlots: number[]
): void {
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

    return {
        locations,
        connections: visibleConnectionsForSlot(map, slot),
        positions,
        regions,
        visibleTiles,
        playerTilePositions
    };
}
