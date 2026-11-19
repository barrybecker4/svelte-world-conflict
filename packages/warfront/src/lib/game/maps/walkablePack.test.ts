import { describe, expect, it } from 'vitest';
import { buildArena } from '#lib/game/maps/arenaFactory.js';
import { normalizeArenaWalkable } from '#lib/game/maps/normalizeArena.js';
import { migrateWalkableToPacked, packWalkable, unpackWalkable } from '#lib/game/maps/walkablePack.js';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';

describe('walkablePack', () => {
    it('round-trips a sparse blocked grid', () => {
        const cells = new Uint8Array(100).fill(1);
        cells[3] = 0;
        cells[50] = 0;
        cells[99] = 0;
        const packed = packWalkable(cells);
        expect(typeof packed).toBe('string');
        expect(packed.length).toBeLessThan(cells.length);
        const unpacked = unpackWalkable(packed, cells.length);
        expect(Array.from(unpacked)).toEqual(Array.from(cells));
    });

    it('migrates legacy number[] to packed string', () => {
        const legacy = [1, 1, 0, 1, 0, 1, 1, 1];
        const packed = migrateWalkableToPacked(legacy, legacy.length);
        expect(unpackWalkable(packed, legacy.length)).toEqual(Uint8Array.from(legacy));
    });

    it('packs frostRift arena much smaller than a JSON number array', () => {
        const arena = buildArena('frostRift', 2, new RandomNumberGenerator('walkable-pack-test'));
        const cellCount = arena.cols * arena.rows;
        const grid = normalizeArenaWalkable(arena);
        const packedJson = JSON.stringify(arena.walkable);
        const arrayJson = JSON.stringify(Array.from(grid));
        expect(packedJson.length).toBeLessThan(arrayJson.length / 4);
        expect(grid.length).toBe(cellCount);
        expect(grid.some(v => v === 0)).toBe(true);
    });

    it('omits walkableGrid from JSON.stringify', () => {
        const arena = buildArena('dustbowl', 2, new RandomNumberGenerator('walkable-json'));
        normalizeArenaWalkable(arena);
        expect(arena.walkableGrid).toBeDefined();
        const parsed = JSON.parse(JSON.stringify(arena)) as { walkable: string; walkableGrid?: unknown };
        expect(typeof parsed.walkable).toBe('string');
        expect(parsed.walkableGrid).toBeUndefined();
    });
});
