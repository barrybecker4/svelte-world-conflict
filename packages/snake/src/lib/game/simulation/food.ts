import type { FoodItem, Point, SnakeEntity, SnakeState } from '$lib/game/entities/gameTypes';
import { getStateRng, persistRngState } from '$lib/game/ai/stateRng';
import {
    distanceToPolylineSkippingNeck,
    isPathBreak,
    toroidalDistance,
    type PolylineDistanceOptions
} from './geometry';

function isClearOfSnakes(
    point: Point,
    snakes: SnakeEntity[],
    thickness: number,
    wrapOpts?: PolylineDistanceOptions
): boolean {
    const minDist = thickness;
    for (const snake of snakes) {
        if (!snake.alive) continue;
        const d = distanceToPolylineSkippingNeck(point, snake.path, 0, wrapOpts);
        if (d < minDist) return false;
    }
    return true;
}

export function spawnFood(state: SnakeState, count: number): void {
    const rng = getStateRng(state);
    const {
        snakeThickness: thickness,
        arenaWidth: w,
        arenaHeight: h,
        wrapBoard
    } = state.gameplaySettings;
    const margin = thickness;
    const living = Object.values(state.snakes);
    const wrapOpts = wrapBoard ? { wrapWidth: w, wrapHeight: h } : undefined;

    for (let n = 0; n < count; n++) {
        let placed: FoodItem | null = null;
        for (let attempt = 0; attempt < 80; attempt++) {
            const x = margin + rng.next() * (w - margin * 2);
            const y = margin + rng.next() * (h - margin * 2);
            const point = { x, y };
            if (!isClearOfSnakes(point, living, thickness, wrapOpts)) continue;
            const overlapsFood = state.foods.some(f => {
                const d = wrapBoard
                    ? toroidalDistance(point, f, w, h)
                    : Math.hypot(f.x - x, f.y - y);
                return d < thickness * 1.5;
            });
            if (overlapsFood) continue;
            placed = {
                id: state.nextFoodId++,
                x,
                y,
                kind: state.gameplaySettings.foodKind
            };
            break;
        }
        if (placed) {
            state.foods.push(placed);
        }
    }

    persistRngState(state, rng);
}

export function ensureFoodCount(state: SnakeState): void {
    const needed = state.gameplaySettings.foodCount - state.foods.length;
    if (needed > 0) spawnFood(state, needed);
}

export function tryEatFood(state: SnakeState, snake: SnakeEntity): boolean {
    const head = snake.path[0];
    if (!head || isPathBreak(head)) return false;
    const eatR = state.gameplaySettings.snakeThickness;
    const { wrapBoard, arenaWidth: w, arenaHeight: h } = state.gameplaySettings;

    for (let i = 0; i < state.foods.length; i++) {
        const food = state.foods[i]!;
        const d = wrapBoard
            ? toroidalDistance(head, food, w, h)
            : Math.hypot(head.x - food.x, head.y - food.y);
        if (d <= eatR) {
            state.foods.splice(i, 1);
            snake.length +=
                state.gameplaySettings.growthPerFood * state.gameplaySettings.snakeThickness;
            const peak = state.peakLength[snake.slotIndex] ?? 0;
            if (snake.length > peak) {
                state.peakLength[snake.slotIndex] = snake.length;
            }
            ensureFoodCount(state);
            return true;
        }
    }
    return false;
}
