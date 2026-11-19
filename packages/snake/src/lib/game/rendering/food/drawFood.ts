import type { FoodKind } from '#lib/game/constants/gameConstants.js';
import { drawApple } from '#lib/game/rendering/food/drawApple.js';
import { drawRat } from '#lib/game/rendering/food/drawRat.js';

export function drawFood(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    thickness: number,
    kind: FoodKind,
    timeMs: number,
    foodId: number
): void {
    if (kind === 'apple') {
        drawApple(ctx, x, y, thickness);
        return;
    }
    drawRat(ctx, x, y, thickness, timeMs, foodId);
}
