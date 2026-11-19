import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { ArenaState } from '#lib/game/entities/gameTypes.js';
import type { ArenaId } from '#lib/game/maps/arenaDefs.js';
import { ARENAS } from '#lib/game/maps/arenaDefs.js';
import { buildArena } from '#lib/game/maps/arenaFactory.js';
import {
    paintCanvasTerrain,
    require2dContext
} from '#lib/renderer/terrain/canvasTerrainPaint.js';

const PREVIEW_SEED = 'arena-preview';

const cache = new Map<ArenaId, HTMLCanvasElement>();

/** Paint arena terrain into a 2D context (ground, water, bridges, blocked, mines). */
export function paintArenaPreview(
    ctx: CanvasRenderingContext2D,
    arena: ArenaState,
    width: number,
    height: number
): void {
    paintCanvasTerrain(ctx, arena, width, height);
}

function getCachedPreview(arenaId: ArenaId, width: number, height: number): HTMLCanvasElement {
    const existing = cache.get(arenaId);
    if (existing && existing.width === width && existing.height === height) {
        return existing;
    }

    const def = ARENAS[arenaId];
    const arena = buildArena(arenaId, def.maxPlayers, new RandomNumberGenerator(PREVIEW_SEED));
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const ctx = require2dContext(offscreen, 'arenaPreview');
    paintArenaPreview(ctx, arena, width, height);
    cache.set(arenaId, offscreen);
    return offscreen;
}

/** Draw a stable terrain preview of an arena onto a canvas (cached per arena id). */
export function drawArenaPreview(canvas: HTMLCanvasElement, arenaId: ArenaId): void {
    const cached = getCachedPreview(arenaId, canvas.width, canvas.height);
    const ctx = require2dContext(canvas, 'arenaPreview');
    ctx.drawImage(cached, 0, 0);
}

/** Test helper: clear the offscreen preview cache. */
export function clearArenaPreviewCache(): void {
    cache.clear();
}
