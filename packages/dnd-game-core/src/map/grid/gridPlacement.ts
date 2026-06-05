import type { ExplorationMap, MapGrid, MapRegion } from '../../types';
import { connectionKey, gridSideIndex } from '../directions/mapDirections';
import { GRID_GROW_STEP, SIDE_OFFSETS, TILE_VOID } from './gridConstants';
import { carveDirectedConnection } from './gridCarving';
import type { MapDirection } from '../directions/mapDirections';
import {
    carveFloorRect,
    createEmptyGrid,
    gridCenterX,
    gridCenterY,
    regionCenter,
    regionSizeForLabel,
    regionsOverlap
} from './gridCore';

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
