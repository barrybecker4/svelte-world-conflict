import type {
    ExplorationMap,
    GameRecord,
    MapConnection,
    MapLandmark,
    MapLocation,
    MapRegion,
    MapRegionAppearance,
    BlueprintEntityKind,
    Scenario
} from '../types';
import {
    entityMarkerPosition,
    visibleEntityMarkersForRoom
} from '../level/blueprintToMap';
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
    hasMovementLanguage,
    inferTravelDirection,
    resolveDiscoverConnectDirection,
    type MapDirection
} from './mapDirections';
import { landmarkMarkerPosition, mergeLandmarks } from './mapLandmarks';
import { regionAppearanceForDiscover, readAppearanceForLocation, isOutdoorLocation, inferIndoorFromScene } from './mapRegionAppearance';
import {
    backfillLocationLevels,
    ensureLocationLevel,
    ensureStartingMapLevel,
    filterExploredByMapLevel,
    inferLevelForDiscover,
    backfillExploredBacktrack,
    reconcileLocationLevels,
    setLocationMapLevel
} from './mapLevels';
import { getScenarioById } from '../scenario/scenarios';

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
    starting?: Scenario['startingLocation'],
    seedText?: string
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
    const appearance =
        starting.appearance ??
        regionAppearanceForDiscover(starting.label, seedText ?? starting.label);
    if (appearance !== 'dungeon') {
        map.regionAppearance = { [loc.id]: appearance };
    }
    carveRegionForLocation(map, loc.id);
    ensureStartingMapLevel(map, loc.id);
    return map;
}

export function ensureExplorationMap(game: GameRecord, starting?: Scenario['startingLocation']): void {
    if (!game.dnd.explorationMap) {
        const slots = Object.keys(game.dnd.sheets)
            .map((k) => parseInt(k, 10))
            .filter((n) => !Number.isNaN(n));
        const scenario = getScenarioById(game.dnd.scenarioId);
        const seedText = scenario?.openingNarration;
        const map = createExplorationMap(
            slots,
            starting ?? scenario?.startingLocation,
            seedText
        );
        if (map) game.dnd.explorationMap = map;
        return;
    }
    backfillLocationLevels(game.dnd.explorationMap);
    reconcileLocationLevels(game.dnd.explorationMap);
    ensureMapHasGrid(game.dnd.explorationMap);
}

/** Normalize map levels and grid once before render or persistence — not during view reads. */
export function prepareExplorationMapForRender(map: ExplorationMap): void {
    if (map.blueprintLevelId) {
        backfillExploredBacktrack(map);
        ensureMapHasGrid(map);
        return;
    }
    backfillLocationLevels(map);
    reconcileLocationLevels(map);
    backfillExploredBacktrack(map);
    ensureMapHasGrid(map);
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
    entityMarkers: Array<{
        x: number;
        y: number;
        kind: BlueprintEntityKind;
        label: string;
    }>;
    regionAppearance: Record<string, MapRegionAppearance>;
}

export function buildMapViewForSlot(
    map: ExplorationMap,
    slot: number,
    sheets: GameRecord['dnd']['sheets'],
    players: GameRecord['players']
): MapViewForSlot {
    if (!map.grid || !map.regions || Object.keys(map.regions).length === 0) {
        prepareExplorationMapForRender(map);
    }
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

    const allRegions = map.regions ?? {};
    const regions: Record<string, MapRegion> = {};
    for (const id of explored) {
        const region = allRegions[id];
        if (region) regions[id] = region;
    }
    if (!map.grid || Object.keys(regions).length === 0) {
        return {
            locations,
            connections: visibleConnectionsForSlot(map, slot),
            positions,
            regions,
            visibleTiles: new Set<number>(),
            playerTilePositions: [],
            creatureMarkers: [],
            doorMarkers: [],
            landmarkMarkers: [],
            entityMarkers: [],
            regionAppearance: {}
        };
    }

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

    const entityMarkers: MapViewForSlot['entityMarkers'] = [];
    for (const loc of locations) {
        const markers = visibleEntityMarkersForRoom(map, loc.id, slot);
        const region = regions[loc.id];
        if (!region || markers.length === 0) continue;
        markers.forEach((marker, index) => {
            const pos = entityMarkerPosition(region, index, markers.length);
            entityMarkers.push({
                x: pos.x,
                y: pos.y,
                kind: marker.kind,
                label: marker.label
            });
        });
    }

    const regionAppearance: Record<string, MapRegionAppearance> = {};
    for (const loc of locations) {
        const app = readAppearanceForLocation(map, loc.id);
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
        entityMarkers,
        regionAppearance
    };
}
