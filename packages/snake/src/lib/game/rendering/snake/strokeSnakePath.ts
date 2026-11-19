import type { Point } from '#lib/game/entities/gameTypes.js';
import { isPathBreak } from '#lib/game/simulation/geometry.js';

export function strokeSnakePath(
    ctx: CanvasRenderingContext2D,
    path: Point[],
    thickness: number,
    color: string
): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    let drawing = false;
    ctx.beginPath();
    for (const p of path) {
        if (isPathBreak(p)) {
            if (drawing) {
                ctx.stroke();
                ctx.beginPath();
                drawing = false;
            }
            continue;
        }
        if (!drawing) {
            ctx.moveTo(p.x, p.y);
            drawing = true;
        } else {
            ctx.lineTo(p.x, p.y);
        }
    }
    if (drawing) ctx.stroke();
}
