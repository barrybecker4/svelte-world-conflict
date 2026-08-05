import type { FoodKind } from '$lib/game/constants/gameConstants';
import { drawRat } from './drawRat';

/** Classic apple silhouette (cleft top, tapered bottom) — not a tomato-like circle. */
function drawApple(ctx: CanvasRenderingContext2D, x: number, y: number, thickness: number): void {
    const r = thickness / 2;
    ctx.save();
    ctx.translate(x, y);

    const bodyGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.18, r * 0.08, 0, r * 0.1, r * 1.15);
    bodyGrad.addColorStop(0, '#fb7185');
    bodyGrad.addColorStop(0.45, '#e11d48');
    bodyGrad.addColorStop(1, '#9f1239');

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.72);
    ctx.bezierCurveTo(r * 0.55, -r * 1.12, r * 1.2, -r * 0.35, r * 0.98, r * 0.28);
    ctx.bezierCurveTo(r * 0.82, r * 0.82, r * 0.38, r * 1.08, 0, r * 0.98);
    ctx.bezierCurveTo(-r * 0.38, r * 1.08, -r * 0.82, r * 0.82, -r * 0.98, r * 0.28);
    ctx.bezierCurveTo(-r * 1.2, -r * 0.35, -r * 0.55, -r * 1.12, 0, -r * 0.72);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = Math.max(1.4, r * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.62);
    ctx.quadraticCurveTo(r * 0.12, -r * 1.05, r * 0.02, -r * 1.22);
    ctx.stroke();

    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.moveTo(r * 0.06, -r * 0.88);
    ctx.quadraticCurveTo(r * 0.72, -r * 1.28, r * 0.78, -r * 0.72);
    ctx.quadraticCurveTo(r * 0.38, -r * 0.7, r * 0.06, -r * 0.88);
    ctx.fill();

    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = Math.max(0.7, r * 0.07);
    ctx.beginPath();
    ctx.moveTo(r * 0.18, -r * 0.9);
    ctx.quadraticCurveTo(r * 0.48, -r * 1.02, r * 0.58, -r * 0.82);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 0.08, r * 0.18, r * 0.32, -0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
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
