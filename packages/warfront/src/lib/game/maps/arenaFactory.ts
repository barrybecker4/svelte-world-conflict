import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { ArenaState, Mine } from '$lib/game/entities/gameTypes';
import { ARENAS, type ArenaId, type WaterLayout } from '$lib/game/maps/arenaDefs';
import {
    findNearestLand,
    isWorldLand,
    paintCapsule,
    paintCircle,
    paintRect
} from '$lib/game/maps/grid';
import { packWalkable } from '$lib/game/maps/walkablePack';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;
const MINE_MIN_SEPARATION = 90;
const SPAWN_CLEAR_RADIUS = 180;
/** Guaranteed mines near each spawn so every player can open with extractors. */
const SPAWN_MINES = 2;
const SPAWN_MINE_DIST = 130;

function paintWaterLayout(
    waterGrid: Uint8Array,
    cols: number,
    rows: number,
    width: number,
    height: number,
    layout: WaterLayout
): void {
    const cx = width / 2;
    const cy = height / 2;
    const halfW = layout.riverHalfWidthFr * width;
    // Extend past the far corner so rivers seal to the edge.
    const outerR = Math.hypot(width, height);

    for (const deg of layout.spokeAnglesDeg) {
        const rad = (deg * Math.PI) / 180;
        const ux = Math.cos(rad);
        const uy = Math.sin(rad);
        const startR = layout.dryCenterFr * width;
        const ax = cx + ux * startR;
        const ay = cy + uy * startR;
        const bx = cx + ux * outerR;
        const by = cy + uy * outerR;
        paintCapsule(waterGrid, cols, rows, ax, ay, bx, by, halfW, 1);

        // Bridge: clear a mid-spoke dry gap.
        const br = layout.bridgeRadiusFr * width;
        const bcx = cx + ux * br;
        const bcy = cy + uy * br;
        const hl = layout.bridgeHalfLenFr * width;
        const hw = layout.bridgeHalfWidthFr * width;
        paintCapsule(
            waterGrid,
            cols,
            rows,
            bcx - ux * hl,
            bcy - uy * hl,
            bcx + ux * hl,
            bcy + uy * hl,
            hw,
            0
        );
    }

    // Ensure dry contested center.
    paintCircle(waterGrid, cols, rows, cx, cy, layout.dryCenterFr * width, 0);
}

export function buildArena(arenaId: ArenaId, playerCount: number, rng: RandomNumberGenerator): ArenaState {
    const def = ARENAS[arenaId];
    const width = def.cols * CELL;
    const height = def.rows * CELL;
    const walkableGrid = new Uint8Array(def.cols * def.rows).fill(1);
    const waterGrid = new Uint8Array(def.cols * def.rows);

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

    if (def.water) {
        paintWaterLayout(waterGrid, def.cols, def.rows, width, height, def.water);
    }

    const spawns = def.spawns.slice(0, Math.max(playerCount, 1)).map(s => ({ x: s.fx * width, y: s.fy * height }));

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

    const mines: Mine[] = [];
    let mineSeq = 1;

    const tryAddMine = (x: number, y: number): boolean => {
        const clamped = findNearestLand(
            arena,
            Math.min(width - 40, Math.max(40, x)),
            Math.min(height - 40, Math.max(40, y))
        );
        if (!isWorldLand(arena, clamped.x, clamped.y)) return false;
        for (const m of mines) {
            const dx = m.x - clamped.x;
            const dy = m.y - clamped.y;
            if (dx * dx + dy * dy < MINE_MIN_SEPARATION * MINE_MIN_SEPARATION) return false;
        }
        mines.push({ id: `mine_${mineSeq++}`, x: clamped.x, y: clamped.y, extractorId: null });
        return true;
    };

    // Guaranteed starter mines around each spawn.
    for (const spawn of spawns) {
        let placed = 0;
        let attempts = 0;
        while (placed < SPAWN_MINES && attempts < 30) {
            attempts++;
            const angle = rng.next() * Math.PI * 2;
            const dist = SPAWN_MINE_DIST * (0.8 + rng.next() * 0.5);
            if (tryAddMine(spawn.x + Math.cos(angle) * dist, spawn.y + Math.sin(angle) * dist)) {
                placed++;
            }
        }
    }

    // Random scatter inside the arena's mine zones.
    for (const zone of def.mineZones) {
        const zcx = zone.fx * width;
        const zcy = zone.fy * height;
        const radius = zone.fr * width;
        let placed = 0;
        let attempts = 0;
        while (placed < zone.count && attempts < 40) {
            attempts++;
            const angle = rng.next() * Math.PI * 2;
            const dist = Math.sqrt(rng.next()) * radius;
            if (tryAddMine(zcx + Math.cos(angle) * dist, zcy + Math.sin(angle) * dist)) {
                placed++;
            }
        }
    }

    arena.mines = mines;
    return arena;
}
