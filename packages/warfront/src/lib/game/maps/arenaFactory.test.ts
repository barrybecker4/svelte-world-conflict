import { describe, expect, it } from 'vitest';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { buildArena } from '#lib/game/maps/arenaFactory.js';
import { isCellLand, isCellWater, worldToCol, worldToRow } from '#lib/game/maps/grid.js';
import { normalizeArenaWater } from '#lib/game/maps/normalizeArena.js';
import { packWalkable, unpackWalkable } from '#lib/game/maps/walkablePack.js';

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

        // Adjacent spoke pairs join near a dry hub (not a star through the center).
        const cx = arena.width / 2;
        const cy = arena.height / 2;
        expect(isCellLand(arena, worldToCol(cx), worldToRow(cy))).toBe(true);
        expect(isCellWater(arena, worldToCol(cx), worldToRow(cy))).toBe(false);

        // One bridge on each radial leg (three rivers × two legs).
        expect(arena.bridgeSpans?.length).toBe(6);
        for (const span of arena.bridgeSpans!) {
            expect(isCellWater(arena, worldToCol(span.x), worldToRow(span.y))).toBe(false);
            expect(isCellLand(arena, worldToCol(span.x), worldToRow(span.y))).toBe(true);
            expect(span.width).toBeLessThan(span.length);
        }

        // Mines land on dry land only.
        for (const mine of arena.mines) {
            expect(isCellLand(arena, worldToCol(mine.x), worldToRow(mine.y))).toBe(true);
        }
    });

    it('keeps the full spawn pad list for fewer players', () => {
        const arena = buildArena('rivergate', 3, new RandomNumberGenerator('rivergate-3'));
        expect(arena.spawns).toHaveLength(6);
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
