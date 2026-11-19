import { describe, expect, it } from 'vitest';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import {
    canPaintCell,
    cellIndex,
    createEmptyOccupancy,
    holeCentersForColors,
    isInGutter,
    isSpigotMouth,
    occupancyBlocksSegment,
    packOccupancyBase64,
    unpackOccupancyBase64
} from '#lib/mpm/occupancy/index.js';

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

describe('holeCentersForColors', () => {
    it('spaces centers evenly inside the side gutters', () => {
        const four = holeCentersForColors(4, n, side);
        expect(four).toHaveLength(4);
        expect(four[0]!).toBeGreaterThanOrEqual(side);
        expect(four[3]!).toBeLessThanOrEqual(n - 1 - side);
        expect(four[1]!).toBeGreaterThan(four[0]!);
        expect(four[2]!).toBeGreaterThan(four[1]!);
        expect(four[3]!).toBeGreaterThan(four[2]!);
    });
});

describe('occupancy pack', () => {
    it('throws when base64 is too short for the grid', () => {
        expect(() => unpackOccupancyBase64('AA==', n)).toThrow(/too short/);
    });

    it('roundtrips a single occupied cell with owner id', () => {
        const occ = createEmptyOccupancy(n);
        occ[cellIndex(10, 20, n)] = 3;
        const restored = unpackOccupancyBase64(packOccupancyBase64(occ), n);
        expect(restored[cellIndex(10, 20, n)]).toBe(3);
        expect(restored[cellIndex(11, 20, n)]).toBe(0);
    });

    it('accepts legacy bitset packs as owner-1 solids', () => {
        const cells = n * n;
        const bytes = new Uint8Array(Math.ceil(cells / 8));
        const idx = cellIndex(10, 20, n);
        bytes[idx >> 3]! |= 1 << (idx & 7);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
        const b64 =
            typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
        const restored = unpackOccupancyBase64(b64, n);
        expect(restored[idx]).toBe(1);
        expect(restored[cellIndex(11, 20, n)]).toBe(0);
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
