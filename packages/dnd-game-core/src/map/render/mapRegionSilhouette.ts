import type { MapGrid, MapRegion, MapRegionAppearance } from '../types';
import { TILE_DOOR, TILE_FLOOR, TILE_VOID, TILE_WALL, getTile } from '../explorationMapGrid';

export function hashLocationSeed(locationId: string): number {
    let h = 2166136261;
    for (let i = 0; i < locationId.length; i++) {
        h ^= locationId.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

/** Deterministic pseudo-noise in [0, 1) for tile coordinates. */
export function silhouetteNoise(seed: number, tx: number, ty: number): number {
    const n = (seed ^ Math.imul(tx, 374761393) ^ Math.imul(ty, 668265263)) >>> 0;
    return ((Math.imul(n, 982451653) >>> 0) % 10000) / 10000;
}

function normalizedRegionCoords(
    tx: number,
    ty: number,
    region: MapRegion
): { nx: number; ny: number; angle: number } {
    const lx = tx + 0.5 - (region.x + region.w / 2);
    const ly = ty + 0.5 - (region.y + region.h / 2);
    const rx = Math.max(region.w / 2 - 0.35, 0.5);
    const ry = Math.max(region.h / 2 - 0.35, 0.5);
    const nx = lx / rx;
    const ny = ly / ry;
    return { nx, ny, angle: Math.atan2(ny, nx) };
}

function edgeWobble(
    appearance: MapRegionAppearance,
    seed: number,
    angle: number,
    tx: number,
    ty: number
): number {
    const noise = silhouetteNoise(seed, tx, ty);
    if (appearance === 'circle') {
        return (
            Math.sin(angle * 2 + seed * 0.0001) * 0.04 + (noise - 0.5) * 0.04
        );
    }
    if (appearance === 'outdoor') {
        return (
            Math.sin(angle * 3 + seed * 0.0001) * 0.22 +
            Math.sin(angle * 5 - 1.2) * 0.14 +
            Math.sin(angle * 8 + 0.8) * 0.1 +
            (noise - 0.5) * 0.16
        );
    }
    return (
        Math.sin(angle * 4 + seed * 0.0002) * 0.24 +
        Math.sin(angle * 7 + 2.1) * 0.16 +
        Math.sin(angle * 11 - 0.7) * 0.1 +
        (noise - 0.5) * 0.22
    );
}

function silhouetteThreshold(appearance: MapRegionAppearance): number {
    if (appearance === 'circle') return 0.96;
    if (appearance === 'outdoor') return 0.88;
    return 0.82;
}

export function tileInRegionBounds(tx: number, ty: number, region: MapRegion): boolean {
    return tx >= region.x && tx < region.x + region.w && ty >= region.y && ty < region.y + region.h;
}

/** Render-time inclusion mask for non-dungeon region silhouettes. */
export function isInsideRegionSilhouette(
    tx: number,
    ty: number,
    region: MapRegion,
    appearance: MapRegionAppearance,
    locationId: string
): boolean {
    if (appearance === 'dungeon') return tileInRegionBounds(tx, ty, region);
    if (!tileInRegionBounds(tx, ty, region)) return false;

    const seed = hashLocationSeed(locationId);
    const { nx, ny, angle } = normalizedRegionCoords(tx, ty, region);
    const distSq = nx * nx + ny * ny;
    const threshold = silhouetteThreshold(appearance) + edgeWobble(appearance, seed, angle, tx, ty);
    return distSq <= threshold * threshold;
}

export function countSilhouetteTiles(
    region: MapRegion,
    appearance: MapRegionAppearance,
    locationId: string
): number {
    let count = 0;
    for (let ty = region.y; ty < region.y + region.h; ty++) {
        for (let tx = region.x; tx < region.x + region.w; tx++) {
            if (isInsideRegionSilhouette(tx, ty, region, appearance, locationId)) count++;
        }
    }
    return count;
}

/** Floor bounds plus the carved wall ring around them. */
export function tileInCarvedFootprint(
    tx: number,
    ty: number,
    region: MapRegion,
    grid: MapGrid
): boolean {
    const tile = getTile(grid, tx, ty);
    if (tile === TILE_VOID) return false;
    if (tileInRegionBounds(tx, ty, region)) return true;
    if (tile !== TILE_WALL) return false;
    const inWallRing =
        tx >= region.x - 1 &&
        tx <= region.x + region.w &&
        ty >= region.y - 1 &&
        ty <= region.y + region.h;
    if (!inWallRing) return false;
    return tx < region.x || tx >= region.x + region.w || ty < region.y || ty >= region.y + region.h;
}

export function isSilhouetteBoundaryWall(
    tx: number,
    ty: number,
    grid: MapGrid,
    region: MapRegion,
    appearance: MapRegionAppearance,
    locationId: string
): boolean {
    if (getTile(grid, tx, ty) !== TILE_WALL) return false;
    const neighbors: Array<[number, number]> = [
        [tx + 1, ty],
        [tx - 1, ty],
        [tx, ty + 1],
        [tx, ty - 1]
    ];
    for (const [nx, ny] of neighbors) {
        if (
            tileInRegionBounds(nx, ny, region) &&
            isInsideRegionSilhouette(nx, ny, region, appearance, locationId) &&
            getTile(grid, nx, ny) === TILE_FLOOR
        ) {
            return true;
        }
    }
    return false;
}

export function shouldShowRegionTile(
    tx: number,
    ty: number,
    grid: MapGrid,
    region: MapRegion,
    appearance: MapRegionAppearance,
    locationId: string
): boolean {
    const tile = getTile(grid, tx, ty);
    if (tile === TILE_VOID) return false;
    if (tile === TILE_DOOR) return true;
    if (appearance === 'dungeon') return tileInCarvedFootprint(tx, ty, region, grid);

    if (!tileInCarvedFootprint(tx, ty, region, grid)) return false;

    const insideSilhouette =
        tileInRegionBounds(tx, ty, region) &&
        isInsideRegionSilhouette(tx, ty, region, appearance, locationId);

    if (tile === TILE_FLOOR) return insideSilhouette;
    if (tile === TILE_WALL) return isSilhouetteBoundaryWall(tx, ty, grid, region, appearance, locationId);
    return false;
}

export function silhouetteExcludesRectangleCorners(
    region: MapRegion,
    appearance: MapRegionAppearance,
    locationId: string
): boolean {
    const corners: Array<[number, number]> = [
        [region.x, region.y],
        [region.x + region.w - 1, region.y],
        [region.x, region.y + region.h - 1],
        [region.x + region.w - 1, region.y + region.h - 1]
    ];
    return corners.some(
        ([tx, ty]) => !isInsideRegionSilhouette(tx, ty, region, appearance, locationId)
    );
}
