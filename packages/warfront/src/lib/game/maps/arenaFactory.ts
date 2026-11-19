import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { ArenaState } from '#lib/game/entities/gameTypes.js';
import { ARENAS, type ArenaId } from '#lib/game/maps/arenaDefs.js';
import { paintCircle, paintRect } from '#lib/game/maps/gridPaint.js';
import { placeArenaMines } from '#lib/game/maps/minePlacement.js';
import { packWalkable } from '#lib/game/maps/walkablePack.js';
import { paintWaterLayout } from '#lib/game/maps/waterLayout.js';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;
const SPAWN_CLEAR_RADIUS = 180;

/** Builds arena terrain. `_playerCount` kept for call-site compatibility; all spawn pads are included. */
export function buildArena(arenaId: ArenaId, _playerCount: number, rng: RandomNumberGenerator): ArenaState {
    const def = ARENAS[arenaId];
    const width = def.cols * CELL;
    const height = def.rows * CELL;
    const walkableGrid = new Uint8Array(def.cols * def.rows).fill(1);
    const waterGrid = new Uint8Array(def.cols * def.rows);
    let bridgeSpans = def.water
        ? paintWaterLayout(waterGrid, def.cols, def.rows, width, height, def.water)
        : undefined;

    for (const feature of def.features) {
        if (feature.kind === 'circle') {
            paintCircle(walkableGrid, def.cols, def.rows, feature.fx * width, feature.fy * height, feature.fr * width, 0);
        } else {
            paintRect(
                walkableGrid,
                def.cols,
                def.rows,
                feature.fx * width,
                feature.fy * height,
                feature.fw * width,
                feature.fh * height,
                0
            );
        }
    }

    const spawns = def.spawns.map(s => ({ x: s.fx * width, y: s.fy * height }));

    // Ensure spawn areas are dry walkable land even if a feature/river overlaps.
    for (const spawn of spawns) {
        paintCircle(walkableGrid, def.cols, def.rows, spawn.x, spawn.y, SPAWN_CLEAR_RADIUS, 1);
        paintCircle(waterGrid, def.cols, def.rows, spawn.x, spawn.y, SPAWN_CLEAR_RADIUS, 0);
    }

    const arena: ArenaState = {
        arenaId,
        width,
        height,
        cols: def.cols,
        rows: def.rows,
        walkable: packWalkable(walkableGrid),
        water: packWalkable(waterGrid),
        bridgeSpans,
        mines: [],
        spawns
    };
    Object.defineProperty(arena, 'walkableGrid', {
        value: walkableGrid,
        writable: true,
        enumerable: false,
        configurable: true
    });
    Object.defineProperty(arena, 'waterGrid', {
        value: waterGrid,
        writable: true,
        enumerable: false,
        configurable: true
    });

    arena.mines = placeArenaMines(arena, def.mineZones, rng);
    return arena;
}
