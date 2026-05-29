import type { MapGrid, MapRegion, MapRegionAppearance } from '../../types';
import { GRID_HEIGHT, GRID_WIDTH, TILE_FLOOR, TILE_VOID, TILE_WALL } from './gridConstants';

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

export function gridCenterX(grid: MapGrid): number {
    return Math.floor(grid.width / 2);
}

export function gridCenterY(grid: MapGrid): number {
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

export function regionsOverlap(a: MapRegion, b: MapRegion, gap = 2): boolean {
    return !(
        a.x + a.w + gap <= b.x ||
        b.x + b.w + gap <= a.x ||
        a.y + a.h + gap <= b.y ||
        b.y + b.h + gap <= a.y
    );
}

export function carveFloorRect(grid: MapGrid, x: number, y: number, w: number, h: number): void {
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
