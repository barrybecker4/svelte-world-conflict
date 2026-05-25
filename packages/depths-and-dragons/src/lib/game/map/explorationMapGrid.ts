import * as ROT from 'rot-js';
import type { ExplorationMap, MapGrid, MapRegion, MapRegionAppearance } from '../types';
import type { MapUpdate } from '../bookkeeping/bookkeeping';
import {
    connectionKey,
    gridSideIndex,
    inferConnectDirectionFromCoords,
    resolveDiscoverConnectDirection,
    type MapDirection
} from './mapDirections';
import { carveLandmarksIntoRegion } from './mapLandmarks';
import { filterExploredByMapLevel } from './mapLevels';

export const TILE_VOID = 0;
export const TILE_FLOOR = 1;
export const TILE_WALL = 2;
export const TILE_DOOR = 3;

export const GRID_WIDTH = 80;
export const GRID_HEIGHT = 80;
const GRID_GROW_STEP = 40;

const SIDE_OFFSETS: Array<{ dx: number; dy: number; side: 'n' | 's' | 'e' | 'w' }> = [
    { dx: 0, dy: -1, side: 'n' },
    { dx: 0, dy: 1, side: 's' },
    { dx: 1, dy: 0, side: 'e' },
    { dx: -1, dy: 0, side: 'w' }
];

export function isCorridorLabel(label: string): boolean {
    return /\b(corridor|passage|tunnel|hallway|stairs|landing|stairwell|hall)\b/i.test(label);
}

export function regionSizeForLabel(
    label: string,
    appearance?: MapRegionAppearance
): { w: number; h: number } {
    if (appearance === 'outdoor') {
        return { w: 11, h: 9 };
    }
    if (isCorridorLabel(label)) {
        return { w: 5, h: 3 };
    }
    return { w: 7, h: 6 };
}

export function createEmptyGrid(): MapGrid {
    return {
        width: GRID_WIDTH,
        height: GRID_HEIGHT,
        tiles: new Array(GRID_WIDTH * GRID_HEIGHT).fill(TILE_VOID)
    };
}

function gridCenterX(grid: MapGrid): number {
    return Math.floor(grid.width / 2);
}

function gridCenterY(grid: MapGrid): number {
    return Math.floor(grid.height / 2);
}

export function tileIndex(grid: MapGrid, x: number, y: number): number {
    return y * grid.width + x;
}

export function getTile(grid: MapGrid, x: number, y: number): number {
    if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) return TILE_VOID;
    return grid.tiles[tileIndex(grid, x, y)] ?? TILE_VOID;
}

export function setTile(grid: MapGrid, x: number, y: number, tile: number): void {
    if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) return;
    grid.tiles[tileIndex(grid, x, y)] = tile;
}

export function regionCenter(region: MapRegion): { x: number; y: number } {
    return {
        x: region.x + region.w / 2,
        y: region.y + region.h / 2
    };
}

function regionsOverlap(a: MapRegion, b: MapRegion, gap = 2): boolean {
    return !(
        a.x + a.w + gap <= b.x ||
        b.x + b.w + gap <= a.x ||
        a.y + a.h + gap <= b.y ||
        b.y + b.h + gap <= a.y
    );
}

function carveFloorRect(grid: MapGrid, x: number, y: number, w: number, h: number): void {
    for (let ty = y; ty < y + h; ty++) {
        for (let tx = x; tx < x + w; tx++) {
            setTile(grid, tx, ty, TILE_FLOOR);
        }
    }
    for (let tx = x - 1; tx <= x + w; tx++) {
        setTile(grid, tx, y - 1, TILE_WALL);
        setTile(grid, tx, y + h, TILE_WALL);
    }
    for (let ty = y; ty < y + h; ty++) {
        setTile(grid, x - 1, ty, TILE_WALL);
        setTile(grid, x + w, ty, TILE_WALL);
    }
}

function candidateOnSide(
    parent: MapRegion,
    size: { w: number; h: number },
    side: (typeof SIDE_OFFSETS)[number],
    gap: number,
    parallelShift = 0
): MapRegion {
    let x = parent.x;
    let y = parent.y;
    if (side.side === 'n') {
        y = parent.y - size.h - gap;
        x = parent.x + Math.floor((parent.w - size.w) / 2) + parallelShift;
    } else if (side.side === 's') {
        y = parent.y + parent.h + gap;
        x = parent.x + Math.floor((parent.w - size.w) / 2) + parallelShift;
    } else if (side.side === 'e') {
        x = parent.x + parent.w + gap;
        y = parent.y + Math.floor((parent.h - size.h) / 2) + parallelShift;
    } else {
        x = parent.x - size.w - gap;
        y = parent.y + Math.floor((parent.h - size.h) / 2) + parallelShift;
    }
    return { x, y, w: size.w, h: size.h };
}

function fitsPlacementCandidate(candidate: MapRegion, existing: MapRegion[]): boolean {
    return !existing.some((r) => regionsOverlap(candidate, r));
}

function pickPlacementNearParent(
    parent: MapRegion,
    size: { w: number; h: number },
    existing: MapRegion[],
    branchIndex: number,
    grid: MapGrid,
    preferredSide?: MapDirection
): MapRegion {
    if (preferredSide != null) {
        const preferred = SIDE_OFFSETS[gridSideIndex(preferredSide)]!;
        for (let gap = 3; gap <= 36; gap += 2) {
            for (let shift = 0; shift <= 16; shift++) {
                const shifts = shift === 0 ? [0] : [shift, -shift];
                for (const parallelShift of shifts) {
                    const candidate = candidateOnSide(
                        parent,
                        size,
                        preferred,
                        gap,
                        parallelShift
                    );
                    if (fitsPlacementCandidate(candidate, existing)) {
                        return candidate;
                    }
                }
            }
        }
    }

    const side =
        preferredSide != null
            ? SIDE_OFFSETS[gridSideIndex(preferredSide)]!
            : SIDE_OFFSETS[branchIndex % SIDE_OFFSETS.length]!;
    const gap = 3;
    const candidate = candidateOnSide(parent, size, side, gap);
    if (fitsPlacementCandidate(candidate, existing)) {
        return candidate;
    }
    for (let ring = 1; ring <= 8; ring++) {
        const sides =
            preferredSide != null
                ? [
                      SIDE_OFFSETS[gridSideIndex(preferredSide)]!,
                      ...SIDE_OFFSETS.filter((s) => s.side !== preferredSide)
                  ]
                : SIDE_OFFSETS;
        for (const s of sides) {
            const nx =
                parent.x +
                (s.side === 'e' ? parent.w + gap + ring : s.side === 'w' ? -size.w - gap - ring : 0) +
                (s.side === 'n' || s.side === 's' ? Math.floor((parent.w - size.w) / 2) : 0);
            const ny =
                parent.y +
                (s.side === 's' ? parent.h + gap + ring : s.side === 'n' ? -size.h - gap - ring : 0) +
                (s.side === 'e' || s.side === 'w' ? Math.floor((parent.h - size.h) / 2) : 0);
            const c: MapRegion = { x: nx, y: ny, w: size.w, h: size.h };
            if (fitsPlacementCandidate(c, existing)) {
                return c;
            }
        }
    }
    return candidate;
}

function shiftRegionsAndDoors(map: ExplorationMap, shiftX: number, shiftY: number): void {
    if (shiftX === 0 && shiftY === 0) return;
    if (map.regions) {
        for (const region of Object.values(map.regions)) {
            region.x += shiftX;
            region.y += shiftY;
        }
    }
    if (map.doorTiles) {
        for (const key of Object.keys(map.doorTiles)) {
            const tile = map.doorTiles[key];
            if (!tile) continue;
            map.doorTiles[key] = { x: tile.x + shiftX, y: tile.y + shiftY };
        }
    }
}

function syncLocationCoordsToRegions(map: ExplorationMap): void {
    if (!map.grid || !map.regions) return;
    const cx = gridCenterX(map.grid);
    const cy = gridCenterY(map.grid);
    for (const [id, region] of Object.entries(map.regions)) {
        const loc = map.locations[id];
        if (!loc) continue;
        const center = regionCenter(region);
        loc.x = (center.x - cx) / 3;
        loc.y = (center.y - cy) / 3;
    }
}

function resizeGridWithShift(
    map: ExplorationMap,
    nextWidth: number,
    nextHeight: number,
    shiftX: number,
    shiftY: number
): void {
    if (!map.grid) return;
    const prev = map.grid;
    const next: MapGrid = {
        width: nextWidth,
        height: nextHeight,
        tiles: new Array(nextWidth * nextHeight).fill(TILE_VOID)
    };
    for (let y = 0; y < prev.height; y++) {
        for (let x = 0; x < prev.width; x++) {
            const nx = x + shiftX;
            const ny = y + shiftY;
            if (nx < 0 || ny < 0 || nx >= next.width || ny >= next.height) continue;
            next.tiles[ny * next.width + nx] = prev.tiles[y * prev.width + x] ?? TILE_VOID;
        }
    }
    map.grid = next;
    shiftRegionsAndDoors(map, shiftX, shiftY);
    syncLocationCoordsToRegions(map);
}

function ensureRegionFitsGrid(map: ExplorationMap, region: MapRegion): MapRegion {
    if (!map.grid) return region;
    let current = { ...region };
    while (
        current.x < 1 ||
        current.y < 1 ||
        current.x + current.w >= map.grid.width - 1 ||
        current.y + current.h >= map.grid.height - 1
    ) {
        const growLeft = current.x < 1 ? GRID_GROW_STEP : 0;
        const growTop = current.y < 1 ? GRID_GROW_STEP : 0;
        const growRight = current.x + current.w >= map.grid.width - 1 ? GRID_GROW_STEP : 0;
        const growBottom = current.y + current.h >= map.grid.height - 1 ? GRID_GROW_STEP : 0;
        resizeGridWithShift(
            map,
            map.grid.width + growLeft + growRight,
            map.grid.height + growTop + growBottom,
            growLeft,
            growTop
        );
        current = {
            x: current.x + growLeft,
            y: current.y + growTop,
            w: current.w,
            h: current.h
        };
    }
    return current;
}

function oppositeDirection(dir: MapDirection): MapDirection {
    return { n: 's', s: 'n', e: 'w', w: 'e' }[dir];
}

function openingOnWall(region: MapRegion, side: 'n' | 's' | 'e' | 'w'): { x: number; y: number } {
    const midX = Math.round(region.x + region.w / 2 - 0.5);
    const midY = Math.round(region.y + region.h / 2 - 0.5);
    switch (side) {
        case 'n':
            return { x: midX, y: region.y - 1 };
        case 's':
            return { x: midX, y: region.y + region.h };
        case 'e':
            return { x: region.x + region.w, y: midY };
        case 'w':
            return { x: region.x - 1, y: midY };
    }
}

export function inferDirectionBetweenRegions(
    parent: MapRegion,
    child: MapRegion
): MapDirection {
    const pc = regionCenter(parent);
    const cc = regionCenter(child);
    const dx = cc.x - pc.x;
    const dy = cc.y - pc.y;
    if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'e' : 'w';
    return dy < 0 ? 'n' : 's';
}

/** Short open ground link between outdoor regions (floor only, no dungeon corridor walls). */
export function carveOpenOutdoorConnection(
    grid: MapGrid,
    parent: MapRegion,
    child: MapRegion,
    direction?: MapDirection
): { x: number; y: number } {
    const dir = direction ?? inferDirectionBetweenRegions(parent, child);
    const parentEdge = openingOnWall(parent, dir);
    const childEdge = openingOnWall(child, oppositeDirection(dir));
    setTile(grid, parentEdge.x, parentEdge.y, TILE_FLOOR);
    setTile(grid, childEdge.x, childEdge.y, TILE_FLOOR);
    carveOutdoorPath(grid, parentEdge, childEdge, dir);
    const midX = Math.round((parentEdge.x + childEdge.x) / 2);
    const midY = Math.round((parentEdge.y + childEdge.y) / 2);
    setTile(grid, midX, midY, TILE_FLOOR);
    return { x: midX, y: midY };
}

function carveOutdoorPath(
    grid: MapGrid,
    from: { x: number; y: number },
    to: { x: number; y: number },
    direction: MapDirection
): void {
    let x = from.x;
    let y = from.y;
    const step = (cx: number, cy: number) => setTile(grid, cx, cy, TILE_FLOOR);
    step(x, y);
    if (direction === 'n' || direction === 's') {
        while (y !== to.y) {
            y += y < to.y ? 1 : -1;
            step(x, y);
        }
        while (x !== to.x) {
            x += x < to.x ? 1 : -1;
            step(x, y);
        }
    } else {
        while (x !== to.x) {
            x += x < to.x ? 1 : -1;
            step(x, y);
        }
        while (y !== to.y) {
            y += y < to.y ? 1 : -1;
            step(x, y);
        }
    }
}

/** Carve a corridor and door on the walls that face each other between two rooms. */
export function carveDirectedConnection(
    grid: MapGrid,
    parent: MapRegion,
    child: MapRegion,
    direction?: MapDirection
): { x: number; y: number } {
    const dir = direction ?? inferDirectionBetweenRegions(parent, child);
    const parentEdge = openingOnWall(parent, dir);
    const childEdge = openingOnWall(child, oppositeDirection(dir));
    setTile(grid, parentEdge.x, parentEdge.y, TILE_FLOOR);
    setTile(grid, childEdge.x, childEdge.y, TILE_FLOOR);
    carveAxisAlignedCorridor(grid, parentEdge, childEdge, dir);
    const doorX = Math.round((parentEdge.x + childEdge.x) / 2);
    const doorY = Math.round((parentEdge.y + childEdge.y) / 2);
    setTile(grid, doorX, doorY, TILE_DOOR);
    return { x: doorX, y: doorY };
}

/** Corridor aligned with the connection direction (avoids L-shaped exits on the wrong wall). */
function carveAxisAlignedCorridor(
    grid: MapGrid,
    from: { x: number; y: number },
    to: { x: number; y: number },
    direction: MapDirection
): void {
    const carve = (cx: number, cy: number) => {
        setTile(grid, cx, cy, TILE_FLOOR);
        for (const [dx, dy] of [
            [0, 0],
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
        ]) {
            const t = getTile(grid, cx + dx, cy + dy);
            if (t === TILE_VOID) setTile(grid, cx + dx, cy + dy, TILE_WALL);
        }
    };
    let x = from.x;
    let y = from.y;
    carve(x, y);
    if (direction === 'n' || direction === 's') {
        while (y !== to.y) {
            y += y < to.y ? 1 : -1;
            carve(x, y);
        }
        while (x !== to.x) {
            x += x < to.x ? 1 : -1;
            carve(x, y);
        }
    } else {
        while (x !== to.x) {
            x += x < to.x ? 1 : -1;
            carve(x, y);
        }
        while (y !== to.y) {
            y += y < to.y ? 1 : -1;
            carve(x, y);
        }
    }
}

function carveCorridorPath(
    grid: MapGrid,
    from: { x: number; y: number },
    to: { x: number; y: number }
): void {
    const tx = Math.round(to.x);
    const ty = Math.round(to.y);
    const fx = Math.round(from.x);
    const fy = Math.round(from.y);
    const passable = (x: number, y: number) => {
        if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) return false;
        const t = getTile(grid, x, y);
        return t === TILE_VOID || t === TILE_FLOOR || t === TILE_DOOR;
    };
    const path: Array<[number, number]> = [];
    const astar = new ROT.Path.AStar(tx, ty, passable, { topology: 4 });
    astar.compute(fx, fy, (x, y) => path.push([x, y]));
    if (path.length === 0) {
        carveManhattanCorridor(grid, from, to);
        return;
    }
    for (const [x, y] of path) {
        setTile(grid, x, y, TILE_FLOOR);
        for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
        ]) {
            const t = getTile(grid, x + dx, y + dy);
            if (t === TILE_VOID) setTile(grid, x + dx, y + dy, TILE_WALL);
        }
    }
}

function carveManhattanCorridor(
    grid: MapGrid,
    from: { x: number; y: number },
    to: { x: number; y: number }
): void {
    let x = Math.round(from.x);
    let y = Math.round(from.y);
    const tx = Math.round(to.x);
    const ty = Math.round(to.y);
    const carve = (cx: number, cy: number) => {
        setTile(grid, cx, cy, TILE_FLOOR);
        for (const [dx, dy] of [
            [0, 0],
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
        ]) {
            const t = getTile(grid, cx + dx, cy + dy);
            if (t === TILE_VOID) setTile(grid, cx + dx, cy + dy, TILE_WALL);
        }
    };
    carve(x, y);
    while (x !== tx) {
        x += x < tx ? 1 : -1;
        carve(x, y);
    }
    while (y !== ty) {
        y += y < ty ? 1 : -1;
        carve(x, y);
    }
}

function countBranchesFrom(map: ExplorationMap, locationId: string): number {
    return map.connections.filter((c) => c.from === locationId || c.to === locationId).length;
}

export function recordDoorTile(
    map: ExplorationMap,
    fromId: string,
    toId: string,
    x: number,
    y: number
): void {
    if (!map.doorTiles) map.doorTiles = {};
    map.doorTiles[connectionKey(fromId, toId)] = { x, y };
}

export function carveRegionForLocation(
    map: ExplorationMap,
    locationId: string,
    connectFrom?: string,
    connectDirection?: MapDirection
): void {
    if (!map.grid) map.grid = createEmptyGrid();
    if (!map.regions) map.regions = {};
    if (map.regions[locationId]) return;

    const loc = map.locations[locationId];
    if (!loc) return;

    const size = regionSizeForLabel(loc.label, map.regionAppearance?.[locationId]);
    const existing = Object.values(map.regions);
    let region: MapRegion;

    if (connectFrom && map.regions[connectFrom]) {
        const parent = map.regions[connectFrom]!;
        const branchIndex = countBranchesFrom(map, connectFrom);
        region = pickPlacementNearParent(
            parent,
            size,
            existing,
            branchIndex,
            map.grid,
            connectDirection
        );
        region = ensureRegionFitsGrid(map, region);
        const dir =
            connectDirection ?? inferDirectionBetweenRegions(parent, region);
        const door = carveDirectedConnection(map.grid, parent, region, dir);
        recordDoorTile(map, connectFrom, locationId, door.x, door.y);
    } else if (existing.length === 0) {
        region = {
            x: gridCenterX(map.grid) - Math.floor(size.w / 2),
            y: gridCenterY(map.grid) - Math.floor(size.h / 2),
            w: size.w,
            h: size.h
        };
    } else {
        region = pickPlacementNearParent(existing[0]!, size, existing, existing.length, map.grid);
        region = ensureRegionFitsGrid(map, region);
    }

    map.regions[locationId] = region;
    carveFloorRect(map.grid, region.x, region.y, region.w, region.h);
    const center = regionCenter(region);
    loc.x = (center.x - gridCenterX(map.grid)) / 3;
    loc.y = (center.y - gridCenterY(map.grid)) / 3;
}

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

export function exploredLocationIdsForGrid(map: ExplorationMap, slot: number): Set<string> {
    const explored = new Set(map.exploredBySlot[String(slot)] ?? []);
    const filtered = filterExploredByMapLevel(map, slot, explored);
    const currentId = map.positions[String(slot)];
    if (currentId) {
        filtered.add(currentId);
    }
    return filtered;
}

function addRegionTiles(grid: MapGrid, region: MapRegion, visible: Set<number>): void {
    for (let y = region.y - 1; y <= region.y + region.h; y++) {
        for (let x = region.x - 1; x <= region.x + region.w; x++) {
            const t = getTile(grid, x, y);
            if (t !== TILE_VOID) {
                visible.add(tileIndex(grid, x, y));
            }
        }
    }
}

function addCorridorBetween(
    grid: MapGrid,
    from: { x: number; y: number },
    to: { x: number; y: number },
    visible: Set<number>
): void {
    let x = Math.round(from.x);
    let y = Math.round(from.y);
    const tx = Math.round(to.x);
    const ty = Math.round(to.y);
    const mark = (cx: number, cy: number) => {
        const t = getTile(grid, cx, cy);
        if (t !== TILE_VOID) visible.add(tileIndex(grid, cx, cy));
    };
    mark(x, y);
    // Mirror the axis order used by carveAxisAlignedCorridor: vertical-first for
    // N/S connections (larger dy), horizontal-first for E/W. Using the wrong
    // order causes the visibility walk to diverge from the carved corridor path,
    // leaving the corridor tiles dark even for explored connections.
    const primaryVertical = Math.abs(ty - y) >= Math.abs(tx - x);
    if (primaryVertical) {
        while (y !== ty) {
            y += y < ty ? 1 : -1;
            mark(x, y);
        }
        while (x !== tx) {
            x += x < tx ? 1 : -1;
            mark(x, y);
        }
    } else {
        while (x !== tx) {
            x += x < tx ? 1 : -1;
            mark(x, y);
        }
        while (y !== ty) {
            y += y < ty ? 1 : -1;
            mark(x, y);
        }
    }
}

/** Tile indices visible to a slot (explored rooms + corridors between explored pairs). */
export function visibleTileIndicesForSlot(map: ExplorationMap, slot: number): Set<number> {
    const explored = exploredLocationIdsForGrid(map, slot);
    const visible = new Set<number>();
    if (!map.grid || !map.regions) return visible;

    for (const id of explored) {
        const r = map.regions[id];
        if (r) addRegionTiles(map.grid, r, visible);
    }

    for (const conn of map.connections) {
        if (!explored.has(conn.from) || !explored.has(conn.to)) continue;
        const a = map.regions[conn.from];
        const b = map.regions[conn.to];
        if (!a || !b) continue;
        addCorridorBetween(map.grid, regionCenter(a), regionCenter(b), visible);
    }

    return visible;
}

export interface TileMapBounds {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
}

export function computeTileBounds(
    map: ExplorationMap,
    visible: Set<number>
): TileMapBounds {
    if (!map.grid || visible.size === 0) {
        return { minX: 0, maxX: map.grid?.width ?? GRID_WIDTH, minY: 0, maxY: map.grid?.height ?? GRID_HEIGHT };
    }
    let minX = map.grid.width;
    let maxX = 0;
    let minY = map.grid.height;
    let maxY = 0;
    for (const idx of visible) {
        const x = idx % map.grid.width;
        const y = Math.floor(idx / map.grid.width);
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
    }
    const pad = 2;
    return {
        minX: Math.max(0, minX - pad),
        maxX: Math.min(map.grid.width, maxX + pad + 1),
        minY: Math.max(0, minY - pad),
        maxY: Math.min(map.grid.height, maxY + pad + 1)
    };
}
