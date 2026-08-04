import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { Point, SnakeEntity, SnakeState } from '$lib/game/entities/gameTypes';
import { wrapPoint } from '$lib/game/simulation/geometry';
import { bodyClearance, wallClearanceAtPoint } from './clearance';

export interface ProbeContext {
    thickness: number;
    wrap: boolean;
    w: number;
    h: number;
    others: SnakeEntity[];
    step: number;
}

export function createProbeContext(state: SnakeState): ProbeContext {
    const { snakeThickness: thickness, wrapBoard: wrap, arenaWidth: w, arenaHeight: h } =
        state.gameplaySettings;
    return {
        thickness,
        wrap,
        w,
        h,
        others: Object.values(state.snakes),
        step: Math.max(1e-6, state.gameplaySettings.speedUnitsPerSec * (SNAKE_CONSTANTS.TICK_MS / 1000))
    };
}

export function stepProbe(
    x: number,
    y: number,
    heading: number,
    ctx: ProbeContext
): Point {
    let nx = x + Math.cos(heading) * ctx.step;
    let ny = y + Math.sin(heading) * ctx.step;
    if (ctx.wrap) {
        const wrapped = wrapPoint({ x: nx, y: ny }, ctx.w, ctx.h);
        nx = wrapped.x;
        ny = wrapped.y;
    }
    return { x: nx, y: ny };
}

export function probeClearance(
    point: Point,
    snake: SnakeEntity,
    ctx: ProbeContext,
    wallMargin: number
): { wall: number; body: number; clear: number } {
    const wall = wallClearanceAtPoint(point, ctx.w, ctx.h, ctx.wrap, wallMargin);
    const wrapOpts = ctx.wrap ? { wrapWidth: ctx.w, wrapHeight: ctx.h } : undefined;
    const body = bodyClearance(point, snake, ctx.others, ctx.thickness, wrapOpts);
    return { wall, body, clear: Math.min(wall, body) };
}

export function isLethalClearance(
    wall: number,
    body: number,
    wrap: boolean,
    lethalWall: number,
    lethalBody: number
): boolean {
    if (!wrap && wall < lethalWall) return true;
    return body < lethalBody;
}

/**
 * True if applying one turn now would collide within a short horizon.
 * Uses a short look so multi-step wall escapes are not blocked, while still
 * catching immediate 180° reverses into the neck/body.
 */
export function nextTurnIsImmediateSuicide(
    state: SnakeState,
    snake: SnakeEntity,
    dir: -1 | 1,
    turnRad: number
): boolean {
    const ctx = createProbeContext(state);
    const look = ctx.thickness * 2.5;
    const margin = ctx.thickness * 0.5;
    const lethalWall = margin * 0.25;
    const lethalBody = ctx.thickness * 0.85;

    let x = snake.path[0]!.x;
    let y = snake.path[0]!.y;
    let heading = snake.heading + dir * turnRad;
    let traveled = 0;

    while (traveled < look) {
        const next = stepProbe(x, y, heading, ctx);
        x = next.x;
        y = next.y;
        traveled += ctx.step;

        const { wall, body } = probeClearance({ x, y }, snake, ctx, margin);
        if (isLethalClearance(wall, body, ctx.wrap, lethalWall, lethalBody)) return true;
    }
    return false;
}
