import * as ROT from 'rot-js';
import type { MapGrid, MapRegion } from '../../types';
import type { MapDirection } from '../directions/mapDirections';
import { TILE_DOOR, TILE_FLOOR, TILE_VOID, TILE_WALL } from './gridConstants';
import { getTile, setTile } from './gridCore';
import { inferDirectionBetweenRegions } from './gridPlacement';

function oppositeDirection(dir: MapDirection): MapDirection {
    const opposite: Record<MapDirection, MapDirection> = { n: 's', s: 'n', e: 'w', w: 'e' };
    return opposite[dir];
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
