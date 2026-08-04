import type { FoodKind } from '$lib/game/constants/gameConstants';
import { drawRat } from './drawRat';

function drawApple(ctx: CanvasRenderingContext2D, x: number, y: number, thickness: number): void {
    const r = thickness / 2;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(x - 1, y - r - 3, 2, 4);
    ctx.strokeStyle = '#166534';
    ctx.lineWidth = Math.max(1, r * 0.15);
    ctx.beginPath();
    ctx.moveTo(x + 1, y - r - 1);
    ctx.quadraticCurveTo(x + r * 0.55, y - r - 2, x + r * 0.45, y - r * 0.55);
    ctx.stroke();
}

export function drawFood(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    thickness: number,
    kind: FoodKind,
    timeMs: number,
    foodId: number
): void {
    ctx.save();
    if (kind === 'apple') {
        drawApple(ctx, x, y, thickness);
    } else {
        drawRat(ctx, x, y, thickness, timeMs, foodId);
    }
    ctx.restore();
}
