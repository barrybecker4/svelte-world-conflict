import type { ExplorationMap, MapGrid, MapRegion } from '../../types';
import { filterExploredByMapLevel } from '../core/levels/mapLevels';
import { GRID_HEIGHT, GRID_WIDTH, TILE_VOID } from './gridConstants';
import { getTile, regionCenter, tileIndex } from './gridCore';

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
