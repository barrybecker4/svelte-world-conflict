import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { ArenaState } from '$lib/game/entities/gameTypes';
import { ARENAS, type ArenaId } from '$lib/game/maps/arenaDefs';
import { buildArena } from '$lib/game/maps/arenaFactory';
import { normalizeArenaWalkable, normalizeArenaWater } from '$lib/game/maps/normalizeArena';
import { THEMES } from '$lib/renderer/themes';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;
const PREVIEW_SEED = 'arena-preview';

const cache = new Map<ArenaId, HTMLCanvasElement>();

function cssColor(hex: number): string {
    return `#${hex.toString(16).padStart(6, '0')}`;
}

/** Paint arena terrain into a 2D context (ground, water, bridges, blocked, mines). */
export function paintArenaPreview(
    ctx: CanvasRenderingContext2D,
    arena: ArenaState,
    width: number,
    height: number
): void {
    const theme = THEMES[ARENAS[arena.arenaId].theme];
    const sx = width / arena.width;
    const sy = height / arena.height;

    ctx.fillStyle = cssColor(theme.groundB);
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = cssColor(theme.groundA);
    ctx.globalAlpha = 0.45;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;

    ctx.fillStyle = cssColor(theme.waterB);
    const water = normalizeArenaWater(arena);
    for (let row = 0; row < arena.rows; row++) {
        for (let col = 0; col < arena.cols; col++) {
            if (water[row * arena.cols + col] === 1) {
                ctx.fillRect(col * CELL * sx, row * CELL * sy, Math.ceil(CELL * sx), Math.ceil(CELL * sy));
            }
        }
    }

    ctx.strokeStyle = cssColor(theme.bridgeA);
    ctx.lineWidth = Math.max(1.5, 3 * Math.min(sx, sy) * CELL * 0.15);
    ctx.lineCap = 'butt';
    for (const span of arena.bridgeSpans ?? []) {
        const hx = Math.cos(span.angle) * (span.length / 2);
        const hy = Math.sin(span.angle) * (span.length / 2);
        ctx.beginPath();
        ctx.moveTo((span.x - hx) * sx, (span.y - hy) * sy);
        ctx.lineTo((span.x + hx) * sx, (span.y + hy) * sy);
        ctx.stroke();
    }

    ctx.fillStyle = cssColor(theme.blockedB);
    const walkable = normalizeArenaWalkable(arena);
    for (let row = 0; row < arena.rows; row++) {
        for (let col = 0; col < arena.cols; col++) {
            if (walkable[row * arena.cols + col] === 0) {
                ctx.fillRect(col * CELL * sx, row * CELL * sy, Math.ceil(CELL * sx), Math.ceil(CELL * sy));
            }
        }
    }

    ctx.fillStyle = cssColor(theme.mineColor);
    for (const mine of arena.mines) {
        ctx.beginPath();
        ctx.arc(mine.x * sx, mine.y * sy, 2, 0, Math.PI * 2);
        ctx.fill();
    }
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
    const ctx = offscreen.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    paintArenaPreview(ctx, arena, width, height);
    cache.set(arenaId, offscreen);
    return offscreen;
}

/** Draw a stable terrain preview of an arena onto a canvas (cached per arena id). */
export function drawArenaPreview(canvas: HTMLCanvasElement, arenaId: ArenaId): void {
    const cached = getCachedPreview(arenaId, canvas.width, canvas.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    ctx.drawImage(cached, 0, 0);
}

/** Test helper: clear the offscreen preview cache. */
export function clearArenaPreviewCache(): void {
    cache.clear();
}
