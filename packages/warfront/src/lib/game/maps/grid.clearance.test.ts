import { describe, expect, it } from 'vitest';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { ArenaState } from '#lib/game/entities/gameTypes.js';
import {
    cellCenterX,
    cellCenterY,
    findNearestClearance,
    hasWorldClearance,
    isWorldPassable
} from '#lib/game/maps/grid.js';
import { normalizeArenaWalkable, normalizeArenaWater, syncWalkablePacked } from '#lib/game/maps/normalizeArena.js';
import { packWalkable } from '#lib/game/maps/walkablePack.js';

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

describe('terrain clearance', () => {
    it('allows a center-passable pose that still overlaps a blocked cell', () => {
        const arena = makeArena(20, 20);
        // Block col 10; stand just outside its left edge so the disk overlaps the wall.
        for (let row = 5; row <= 12; row++) block(arena, 10, row);

        const wallLeft = 10 * CELL;
        const x = wallLeft - 4; // center still in col 9
        const y = cellCenterY(8);
        expect(isWorldPassable(arena, x, y, false)).toBe(true);
        expect(hasWorldClearance(arena, x, y, 11, false)).toBe(false);
    });

    it('accepts a cell-center pose beside a wall for tank-sized units', () => {
        const arena = makeArena(20, 20);
        for (let row = 5; row <= 12; row++) block(arena, 10, row);
        const x = cellCenterX(9);
        const y = cellCenterY(8);
        expect(hasWorldClearance(arena, x, y, 11, false)).toBe(true);
    });

    it('ejects an overlapping pose to a cleared cell center', () => {
        const arena = makeArena(20, 20);
        for (let row = 5; row <= 12; row++) block(arena, 10, row);
        for (let col = 5; col <= 10; col++) block(arena, col, 12);

        const wallLeft = 10 * CELL;
        const wallTop = 12 * CELL;
        const stuck = { x: wallLeft - 3, y: wallTop - 3 };
        expect(isWorldPassable(arena, stuck.x, stuck.y, false)).toBe(true);
        expect(hasWorldClearance(arena, stuck.x, stuck.y, 11, false)).toBe(false);

        const safe = findNearestClearance(arena, stuck.x, stuck.y, 11, false);
        expect(hasWorldClearance(arena, safe.x, safe.y, 11, false)).toBe(true);
    });
});
