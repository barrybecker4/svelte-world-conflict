import type { FoodItem, Point, SnakeEntity, SnakeState } from '$lib/game/entities/gameTypes';
import { pointDistance } from '$lib/game/simulation/geometry';
import type { AiConfig } from './aiDifficultyConfig';
import { angleDiff, bodyAwayBonus, wallAwayBonus } from './clearance';
import {
    createProbeContext,
    isLethalClearance,
    probeClearance,
    stepProbe,
    type ProbeContext
} from './probe';

/** Clearance-only lethality is separate from preference biases (food can be negative). */
export type TurnScore = { total: number; clear: number; lethal: boolean };

export const LETHAL_TOTAL = -1000;

export function maxPlanTurns(config: AiConfig, turnAngleDegrees: number): number {
    const angle = Math.max(1, turnAngleDegrees);
    return Math.min(9, Math.ceil(config.planHorizonDegrees / angle));
}

export function emergencyCooldownTicks(config: AiConfig, turnAngleDegrees: number): number {
    return Math.max(1, Math.ceil(config.minTicksBetweenTurns * 0.5 * (turnAngleDegrees / 90)));
}

export function turnMargin(thickness: number, turnAngleDegrees: number): number {
    return thickness * 2.5 * (turnAngleDegrees / 90);
}

export function nearestFood(state: SnakeState, head: Point): FoodItem | null {
    if (state.foods.length === 0) return null;
    const { wrapBoard, arenaWidth: w, arenaHeight: h } = state.gameplaySettings;
    let best = state.foods[0]!;
    let bestD = Infinity;
    for (const food of state.foods) {
        const d = pointDistance(head, food, wrapBoard, w, h);
        if (d < bestD) {
            bestD = d;
            best = food;
        }
    }
    return best;
}

function foodAimAngle(head: Point, food: Point, wrap: boolean, w: number, h: number): number {
    let dx = food.x - head.x;
    let dy = food.y - head.y;
    if (wrap) {
        if (dx > w / 2) dx -= w;
        else if (dx < -w / 2) dx += w;
        if (dy > h / 2) dy -= h;
        else if (dy < -h / 2) dy += h;
    }
    return Math.atan2(dy, dx);
}

function foodBiasScore(
    snake: SnakeEntity,
    heading: number,
    foodTarget: Point,
    config: AiConfig,
    thickness: number,
    wrap: boolean,
    w: number,
    h: number
): number {
    const head = snake.path[0]!;
    const toFood = foodAimAngle(head, foodTarget, wrap, w, h);
    const align = Math.cos(angleDiff(heading, toFood));
    const dist = pointDistance(head, foodTarget, wrap, w, h);
    const near = Math.max(0, 1 - dist / (Math.max(w, h) * 0.75));
    return align * config.foodBias * (8 + 12 * near) * thickness;
}

function preferenceScore(
    snake: SnakeEntity,
    tipX: number,
    tipY: number,
    heading: number,
    dir: -1 | 0 | 1,
    turnRad: number,
    minClear: number,
    foodTarget: Point | null,
    config: AiConfig,
    ctx: ProbeContext
): number {
    let score = minClear;
    const { thickness, wrap, w, h } = ctx;

    const centerBias =
        1 - Math.hypot(tipX - w / 2, tipY - h / 2) / (Math.hypot(w, h) * 0.5 + 1);
    score += centerBias * thickness * 0.35;

    if (foodTarget) {
        score += foodBiasScore(snake, heading, foodTarget, config, thickness, wrap, w, h);
    }

    const keep = dir === 0 ? 1 : Math.cos(turnRad);
    score += keep * thickness * 1.5;

    const head = snake.path[0]!;
    score += wallAwayBonus(head.x, head.y, heading, w, h, wrap, thickness);
    const wrapOpts = wrap ? { wrapWidth: w, wrapHeight: h } : undefined;
    score +=
        bodyAwayBonus(head, heading, snake, ctx.others, thickness, wrapOpts) *
        config.bodyAwayScale;

    return score;
}

/**
 * Score a committed turn plan: apply ±turnRad every emergencyGap ticks for up to
 * maxPlanTurns, then continue straight. Samples clearance along the polyline.
 */
export function scoreCommittedTurn(
    state: SnakeState,
    snake: SnakeEntity,
    dir: -1 | 0 | 1,
    turnRad: number,
    config: AiConfig,
    foodTarget: Point | null,
    emergencyGap: number,
    planTurns: number
): TurnScore {
    const ctx = createProbeContext(state);
    const look = config.lookAheadWidths * ctx.thickness;
    const margin = config.clearanceWidths * ctx.thickness;
    const lethalWall = margin * 0.25;
    const lethalBody = ctx.thickness * 0.85;

    let x = snake.path[0]!.x;
    let y = snake.path[0]!.y;
    let heading = snake.heading;
    let turnsApplied = 0;
    let ticksUntilTurn = 0;
    let traveled = 0;
    let minClear = Infinity;
    let tipX = x;
    let tipY = y;

    while (traveled < look) {
        if (dir !== 0 && turnsApplied < planTurns && ticksUntilTurn <= 0) {
            heading += dir * turnRad;
            turnsApplied += 1;
            ticksUntilTurn = emergencyGap;
        }

        const next = stepProbe(x, y, heading, ctx);
        x = next.x;
        y = next.y;
        traveled += ctx.step;
        ticksUntilTurn -= 1;
        tipX = x;
        tipY = y;

        const { wall, body, clear } = probeClearance({ x, y }, snake, ctx, margin);
        if (isLethalClearance(wall, body, ctx.wrap, lethalWall, lethalBody)) {
            return { total: LETHAL_TOTAL, clear: LETHAL_TOTAL, lethal: true };
        }
        minClear = Math.min(minClear, clear);
    }

    if (!Number.isFinite(minClear)) {
        minClear = look;
    }

    return {
        total: preferenceScore(
            snake,
            tipX,
            tipY,
            heading,
            dir,
            turnRad,
            minClear,
            foodTarget,
            config,
            ctx
        ),
        clear: minClear,
        lethal: false
    };
}
