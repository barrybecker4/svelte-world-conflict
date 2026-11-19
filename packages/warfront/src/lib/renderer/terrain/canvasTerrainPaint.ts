import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { ArenaState } from '#lib/game/entities/gameTypes.js';
import { ARENAS } from '#lib/game/maps/arenaDefs.js';
import { normalizeArenaWalkable, normalizeArenaWater } from '#lib/game/maps/normalizeArena.js';
import { THEMES } from '#lib/renderer/terrain/themes.js';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;

export function cssColor(hex: number): string {
    return `#${hex.toString(16).padStart(6, '0')}`;
}

export interface CanvasTerrainPaintOpts {
    /** When set, used instead of raw arena walkability for blocked paint. */
    walkableOverride?: ArrayLike<number>;
}

/** Paint arena terrain into a 2D context (ground, water, bridges, blocked, mines). */
export function paintCanvasTerrain(
    ctx: CanvasRenderingContext2D,
    arena: ArenaState,
    width: number,
    height: number,
    opts: CanvasTerrainPaintOpts = {}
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
                ctx.fillRect(
                    col * CELL * sx,
                    row * CELL * sy,
                    Math.ceil(CELL * sx),
                    Math.ceil(CELL * sy)
                );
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
    const walkable = opts.walkableOverride ?? normalizeArenaWalkable(arena);
    for (let row = 0; row < arena.rows; row++) {
        for (let col = 0; col < arena.cols; col++) {
            if (walkable[row * arena.cols + col] === 0) {
                ctx.fillRect(
                    col * CELL * sx,
                    row * CELL * sy,
                    Math.ceil(CELL * sx),
                    Math.ceil(CELL * sy)
                );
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

export function require2dContext(canvas: HTMLCanvasElement, label: string): CanvasRenderingContext2D {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(`${label}: 2D canvas context unavailable`);
    return ctx;
}
