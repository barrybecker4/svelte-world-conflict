import type { Point } from '#lib/game/entities/gameTypes.js';
import { isPathBreak } from '#lib/game/simulation/geometry.js';
import { headingFromPath } from '#lib/game/rendering/snake/headingFromPath.js';
import { strokeSnakePath } from '#lib/game/rendering/snake/strokeSnakePath.js';
import { drawSnakeFace } from '#lib/game/rendering/snake/snakeFace.js';

function drawHighlightGlow(
    ctx: CanvasRenderingContext2D,
    path: Point[],
    thickness: number,
    glow: string,
    alpha: number
): void {
    ctx.save();
    ctx.globalAlpha = alpha * 0.35;
    ctx.shadowColor = glow;
    ctx.shadowBlur = thickness * 1.35;
    strokeSnakePath(ctx, path, thickness * 1.15, glow);
    ctx.restore();
}

function drawHeadDisk(
    ctx: CanvasRenderingContext2D,
    head: Point,
    thickness: number,
    color: string
): void {
    const r = thickness / 2;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(head.x, head.y, r, 0, Math.PI * 2);
    ctx.fill();
}

export function drawSnake(
    ctx: CanvasRenderingContext2D,
    path: Point[],
    thickness: number,
    color: string,
    alpha: number,
    options?: { highlight?: boolean; glow?: string; heading?: number }
): void {
    if (path.length < 1) return;
    const highlight = options?.highlight === true;
    const glow = options?.glow ?? color;
    const heading = options?.heading ?? headingFromPath(path, 0);

    ctx.save();
    ctx.globalAlpha = alpha;

    if (highlight) {
        drawHighlightGlow(ctx, path, thickness, glow, alpha);
    }

    strokeSnakePath(ctx, path, thickness, color);

    const head = path.find(p => !isPathBreak(p));
    if (head) {
        drawHeadDisk(ctx, head, thickness, color);
        drawSnakeFace(ctx, head, heading, thickness, { local: highlight, glow });
    }
    ctx.restore();
}
