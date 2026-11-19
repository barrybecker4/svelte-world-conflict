import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { Point, SnakeEntity, SnakeState } from '#lib/game/entities/gameTypes.js';
import { wrapPoint } from '#lib/game/simulation/geometry.js';
import {
    bodyClearance,
    headClearance,
    othersBodyClearance,
    wallClearanceAtPoint
} from './clearance';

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

/** Snapshot of other snakes' heads for constant-heading projection during a probe. */
export function initGhostHeads(others: SnakeEntity[]): Point[] {
    return others.map(other => {
        const head = other.path[0];
        return head ? { x: head.x, y: head.y } : { x: 0, y: 0 };
    });
}

/** Advance each living other's ghost head one step along its current heading. */
export function advanceGhostHeads(ghostHeads: Point[], others: SnakeEntity[], ctx: ProbeContext): void {
    for (let i = 0; i < others.length; i++) {
        const other = others[i]!;
        if (!other.alive) continue;
        const g = ghostHeads[i]!;
        ghostHeads[i] = stepProbe(g.x, g.y, other.heading, ctx);
    }
}

export function probeClearance(
    point: Point,
    snake: SnakeEntity,
    ctx: ProbeContext,
    wallMargin: number,
    ghostHeads?: Point[]
): { wall: number; body: number; head: number; otherClear: number; clear: number } {
    const wall = wallClearanceAtPoint(point, ctx.w, ctx.h, ctx.wrap, wallMargin);
    const wrapOpts = ctx.wrap ? { wrapWidth: ctx.w, wrapHeight: ctx.h } : undefined;
    const body = bodyClearance(point, snake, ctx.others, ctx.thickness, wrapOpts);
    const othersBody = othersBodyClearance(point, snake, ctx.others, ctx.thickness, wrapOpts);
    const head = headClearance(point, snake, ctx.others, ctx.wrap, ctx.w, ctx.h, ghostHeads);
    const otherClear = Math.min(othersBody, head);
    return { wall, body, head, otherClear, clear: Math.min(wall, body, head) };
}

export function isLethalClearance(
    wall: number,
    body: number,
    head: number,
    wrap: boolean,
    lethalWall: number,
    lethalBody: number,
    lethalHead: number
): boolean {
    if (!wrap && wall < lethalWall) return true;
    if (body < lethalBody) return true;
    return head < lethalHead;
}

/**
 * True if applying one turn now would collide within a short horizon.
 * Body/head use a long look once the snake is already curling (2nd+ same-dir or
 * residual curl); walls always use a short look so wall escapes stay viable.
 */
export function nextTurnIsImmediateSuicide(
    state: SnakeState,
    snake: SnakeEntity,
    dir: -1 | 1,
    turnRad: number
): boolean {
    const ctx = createProbeContext(state);
    const chainSteps = snake.aiRecentTurnDir === dir ? (snake.aiCommitSteps ?? 0) + 1 : 1;
    const curling =
        chainSteps >= 2 ||
        Math.abs(snake.aiCurlDegrees ?? 0) >= 45 ||
        (snake.aiRecentTurnDir === dir && (snake.aiStraightSinceTurn ?? 0) < 8);
    const lookBody = ctx.thickness * (curling ? 8 : 2.5);
    const lookWall = ctx.thickness * 2.5;
    const margin = ctx.thickness * 0.5;
    const lethalWall = margin * 0.25;
    const lethalBody = ctx.thickness * 0.85;
    const lethalHead = ctx.thickness;

    let x = snake.path[0]!.x;
    let y = snake.path[0]!.y;
    let heading = snake.heading + dir * turnRad;
    let traveled = 0;
    const ghostHeads = initGhostHeads(ctx.others);
    const look = Math.max(lookBody, lookWall);

    while (traveled < look) {
        const next = stepProbe(x, y, heading, ctx);
        x = next.x;
        y = next.y;
        traveled += ctx.step;
        advanceGhostHeads(ghostHeads, ctx.others, ctx);

        const { wall, body, head } = probeClearance({ x, y }, snake, ctx, margin, ghostHeads);
        if (traveled <= lookBody && (body < lethalBody || head < lethalHead)) return true;
        if (!ctx.wrap && traveled <= lookWall && wall < lethalWall) return true;
    }
    return false;
}
