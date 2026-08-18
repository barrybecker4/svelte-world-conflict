import { describe, expect, it } from 'vitest';
import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import {
    canPaintCell,
    cellIndex,
    createEmptyOccupancy,
    isInGutter,
    isSpigotMouth,
    occupancyBlocksSegment
} from '$lib/mpm/occupancy';

const n = SPLASH_CONSTANTS.GRID_N;
const side = SPLASH_CONSTANTS.GUTTER_CELLS;
const top = SPLASH_CONSTANTS.TOP_GUTTER_CELLS;
const holeR = SPLASH_CONSTANTS.HOLE_RADIUS_CELLS;
const half = SPLASH_CONSTANTS.SPIGOT_HALF_WIDTH_CELLS;
const centers = [40];

function paint(
    i: number,
    j: number
): boolean {
    return canPaintCell(i, j, n, side, centers, holeR, half, top);
}

describe('occupancy keep-out', () => {
    it('treats top and side gutters as unpaintable', () => {
        expect(isInGutter(40, n - 1, n, side, top)).toBe(true);
        expect(isInGutter(40, n - top, n, side, top)).toBe(true);
        expect(isInGutter(40, n - top - 1, n, side, top)).toBe(false);
        expect(isInGutter(0, 40, n, side, top)).toBe(true);
        expect(isInGutter(n - 1, 40, n, side, top)).toBe(true);
        expect(isInGutter(side, 40, n, side, top)).toBe(false);
        expect(paint(40, n - top)).toBe(false);
        expect(paint(0, 40)).toBe(false);
        expect(paint(side, 40)).toBe(true);
    });

    it('keeps a 2-cell overflow under the spigot so the nozzle cannot be painted shut', () => {
        expect(isSpigotMouth(40, n - 1, n, top, centers, half)).toBe(true);
        expect(paint(40, n - SPLASH_CONSTANTS.SPIGOT_DEPTH_CELLS - 1)).toBe(false);
        expect(paint(40, n - top)).toBe(false);
        // First playable row is below the overflow channel.
        expect(paint(40, n - top - 1)).toBe(true);
    });
});

describe('occupancyBlocksSegment', () => {
    it('lets a ray stay in an empty cell and blocks a one-cell wall', () => {
        const occ = createEmptyOccupancy(n);
        occ[cellIndex(40, 20, n)] = 1;
        expect(occupancyBlocksSegment(40.5, 21.4, 40.6, 21.2, occ, n)).toBe(false);
        expect(occupancyBlocksSegment(40.5, 21.4, 40.5, 19.5, occ, n)).toBe(true);
        expect(occupancyBlocksSegment(40.5, 21.4, 40.5, 20.2, occ, n)).toBe(true);
    });

    it('blocks the far side of a diagonal stair', () => {
        const occ = createEmptyOccupancy(n);
        for (let i = 30; i <= 50; i++) occ[cellIndex(i, 60 - i, n)] = 1;
        expect(occupancyBlocksSegment(40.5, 21.2, 40.5, 19.4, occ, n)).toBe(true);
        expect(occupancyBlocksSegment(40.5, 21.2, 41.4, 21.3, occ, n)).toBe(false);
    });
});
