import { describe, expect, it } from 'vitest';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { ArenaState } from '#lib/game/entities/gameTypes.js';
import { normalizeArenaWalkable, normalizeArenaWater, syncWalkablePacked } from '#lib/game/maps/normalizeArena.js';
import { packWalkable } from '#lib/game/maps/walkablePack.js';
import { findPath } from '#lib/game/simulation/map/pathfinding.js';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;

function makeArena(cols: number, rows: number): ArenaState {
    const grid = new Uint8Array(cols * rows).fill(1);
    const arena: ArenaState = {
        arenaId: 'dustbowl',
        width: cols * CELL,
        height: rows * CELL,
        cols,
        rows,
        walkable: packWalkable(grid),
        mines: [],
        spawns: []
    };
    normalizeArenaWalkable(arena);
    normalizeArenaWater(arena);
    return arena;
}

function block(arena: ArenaState, col: number, row: number): void {
    const grid = normalizeArenaWalkable(arena);
    grid[row * arena.cols + col] = 0;
    syncWalkablePacked(arena);
}

function flood(arena: ArenaState, col: number, row: number): void {
    const grid = normalizeArenaWater(arena);
    grid[row * arena.cols + col] = 1;
    arena.water = packWalkable(grid);
}

function center(col: number, row: number): { x: number; y: number } {
    return { x: col * CELL + CELL / 2, y: row * CELL + CELL / 2 };
}

describe('findPath', () => {
    it('finds a direct path in open terrain ending at the target', () => {
        const arena = makeArena(20, 20);
        const from = center(2, 2);
        const to = center(15, 15);
        const path = findPath(arena, from.x, from.y, to.x, to.y);
        expect(path).not.toBeNull();
        const last = path![path!.length - 1]!;
        expect(Math.hypot(last.x - to.x, last.y - to.y)).toBeLessThan(CELL);
    });

    it('routes around a wall through the gap', () => {
        const arena = makeArena(20, 20);
        // Vertical wall at col 10 with a gap at row 18.
        for (let row = 0; row < 18; row++) block(arena, 10, row);

        const from = center(2, 2);
        const to = center(17, 2);
        const path = findPath(arena, from.x, from.y, to.x, to.y);
        expect(path).not.toBeNull();
        // Path must dip down toward the gap (row 18) to get through.
        const maxY = Math.max(...path!.map(p => p.y));
        expect(maxY).toBeGreaterThan(15 * CELL);
        const last = path![path!.length - 1]!;
        expect(Math.hypot(last.x - to.x, last.y - to.y)).toBeLessThan(CELL);
    });

    it('paths to the closest approach point when the goal is fully enclosed', () => {
        const arena = makeArena(20, 20);
        // Wall off a room around (15, 15); interior stays walkable but unreachable.
        for (let col = 13; col <= 17; col++) {
            block(arena, col, 13);
            block(arena, col, 17);
        }
        for (let row = 13; row <= 17; row++) {
            block(arena, 13, row);
            block(arena, 17, row);
        }

        const from = center(2, 2);
        const to = center(15, 15);
        const path = findPath(arena, from.x, from.y, to.x, to.y);
        // Units should walk up to the wall, not enter the room.
        expect(path).not.toBeNull();
        const last = path![path!.length - 1]!;
        const lastCol = Math.floor(last.x / CELL);
        const lastRow = Math.floor(last.y / CELL);
        const insideRoom = lastCol > 13 && lastCol < 17 && lastRow > 13 && lastRow < 17;
        expect(insideRoom).toBe(false);
    });

    it('smooths collinear waypoints on open ground', () => {
        const arena = makeArena(30, 5);
        const from = center(1, 2);
        const to = center(28, 2);
        const path = findPath(arena, from.x, from.y, to.x, to.y);
        expect(path).not.toBeNull();
        // A straight unobstructed line should collapse to very few waypoints.
        expect(path!.length).toBeLessThanOrEqual(3);
    });

    it('blocks non-amphibious units from crossing open water', () => {
        const arena = makeArena(20, 10);
        // Vertical river with no bridge.
        for (let row = 0; row < 10; row++) flood(arena, 10, row);

        const from = center(2, 5);
        const to = center(17, 5);
        const tankPath = findPath(arena, from.x, from.y, to.x, to.y, false);
        expect(tankPath).not.toBeNull();
        const tankLast = tankPath![tankPath!.length - 1]!;
        expect(Math.floor(tankLast.x / CELL)).toBeLessThan(10);

        const scoutPath = findPath(arena, from.x, from.y, to.x, to.y, true);
        expect(scoutPath).not.toBeNull();
        const scoutLast = scoutPath![scoutPath!.length - 1]!;
        expect(Math.hypot(scoutLast.x - to.x, scoutLast.y - to.y)).toBeLessThan(CELL);
    });

    it('lets non-amphibious units cross via a bridge gap', () => {
        const arena = makeArena(20, 10);
        for (let row = 0; row < 10; row++) flood(arena, 10, row);
        // Bridge at row 5.
        const water = normalizeArenaWater(arena);
        water[5 * arena.cols + 10] = 0;
        arena.water = packWalkable(water);

        const from = center(2, 5);
        const to = center(17, 5);
        const path = findPath(arena, from.x, from.y, to.x, to.y, false);
        expect(path).not.toBeNull();
        const last = path![path!.length - 1]!;
        expect(Math.hypot(last.x - to.x, last.y - to.y)).toBeLessThan(CELL);
        // Reached the far bank (open water alone cannot).
        expect(Math.floor(last.x / CELL)).toBeGreaterThan(10);
    });
});
