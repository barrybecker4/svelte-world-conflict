import { describe, expect, it } from 'vitest';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { buildArena } from '$lib/game/maps/arenaFactory';
import { isCellLand, isCellWater, worldToCol, worldToRow } from '$lib/game/maps/grid';
import { normalizeArenaWater } from '$lib/game/maps/normalizeArena';
import { packWalkable, unpackWalkable } from '$lib/game/maps/walkablePack';
import { ARENAS } from '$lib/game/maps/arenaDefs';

describe('buildArena rivergate', () => {
    it('builds with six spawns, water, and dry bridges', () => {
        const arena = buildArena('rivergate', 6, new RandomNumberGenerator('rivergate-test'));
        expect(arena.arenaId).toBe('rivergate');
        expect(arena.cols).toBe(160);
        expect(arena.rows).toBe(120);
        expect(arena.spawns).toHaveLength(6);
        expect(arena.water).toBeTruthy();

        const water = normalizeArenaWater(arena);
        expect(water.some(v => v === 1)).toBe(true);

        // Dry contested center should be land.
        const cx = arena.width / 2;
        const cy = arena.height / 2;
        expect(isCellLand(arena, worldToCol(cx), worldToRow(cy))).toBe(true);

        // Each spoke should have a dry bridge at bridgeRadiusFr.
        const layout = ARENAS.rivergate.water!;
        for (const deg of layout.spokeAnglesDeg) {
            const rad = (deg * Math.PI) / 180;
            const br = layout.bridgeRadiusFr * arena.width;
            const bx = cx + Math.cos(rad) * br;
            const by = cy + Math.sin(rad) * br;
            expect(isCellWater(arena, worldToCol(bx), worldToRow(by))).toBe(false);
            expect(isCellLand(arena, worldToCol(bx), worldToRow(by))).toBe(true);
        }

        // Mines land on dry land only.
        for (const mine of arena.mines) {
            expect(isCellLand(arena, worldToCol(mine.x), worldToRow(mine.y))).toBe(true);
        }
    });

    it('slices spawns for fewer players', () => {
        const arena = buildArena('rivergate', 3, new RandomNumberGenerator('rivergate-3'));
        expect(arena.spawns).toHaveLength(3);
    });
});

describe('water pack', () => {
    it('round-trips water grid via pack/unpack', () => {
        const cells = new Uint8Array(64);
        cells[4] = 1;
        cells[20] = 1;
        const packed = packWalkable(cells);
        expect(unpackWalkable(packed, 64)).toEqual(Uint8Array.from(cells));
    });

    it('omits waterGrid from JSON.stringify', () => {
        const arena = buildArena('rivergate', 2, new RandomNumberGenerator('water-json'));
        normalizeArenaWater(arena);
        expect(arena.waterGrid).toBeDefined();
        const parsed = JSON.parse(JSON.stringify(arena)) as { water?: string; waterGrid?: unknown };
        expect(typeof parsed.water).toBe('string');
        expect(parsed.waterGrid).toBeUndefined();
    });
});
