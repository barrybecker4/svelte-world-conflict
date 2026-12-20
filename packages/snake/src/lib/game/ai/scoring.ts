import type { FoodItem, Point, SnakeEntity, SnakeState } from '#lib/game/entities/gameTypes.js';
import { pointDistance } from '#lib/game/simulation/geometry.js';
import type { AiConfig } from './aiDifficultyConfig';
import { angleDiff, bodyAwayBonus, wallAwayBonus } from './clearance';
import {
    advanceGhostHeads,
    createProbeContext,
    initGhostHeads,
    isLethalClearance,
    probeClearance,
    stepProbe,
    type ProbeContext
} from './probe';

/** Clearance-only lethality is separate from preference biases (food can be negative). */
export type TurnScore = {
    total: number;
    clear: number;
    /** Min clearance to other snakes (static bodies + projected heads) along the plan. */
    otherClear: number;
    lethal: boolean;
};

export const LETHAL_TOTAL = -1000;

export function maxPlanTurns(config: AiConfig, turnAngleDegrees: number): number {
    const angle = Math.max(1, turnAngleDegrees);
    // Cap 12 so 10° hard can plan a full ~120° arc (ceil(120/10)=12).
    return Math.min(12, Math.ceil(config.planHorizonDegrees / angle));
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
    h: number,
    threatScale: number
): number {
    if (threatScale <= 0) return 0;
    const head = snake.path[0]!;
    const toFood = foodAimAngle(head, foodTarget, wrap, w, h);
    const align = Math.cos(angleDiff(heading, toFood));
    const dist = pointDistance(head, foodTarget, wrap, w, h);
    const near = Math.max(0, 1 - dist / (Math.max(w, h) * 0.75));
    return align * config.foodBias * (8 + 12 * near) * thickness * threatScale;
}

function preferenceScore(
    snake: SnakeEntity,
    tipX: number,
    tipY: number,
    heading: number,
    dir: -1 | 0 | 1,
    turnRad: number,
    minClear: number,
    minOtherClear: number,
    foodTarget: Point | null,
    config: AiConfig,
    ctx: ProbeContext
): number {
    let score = minClear;
    const { thickness, wrap, w, h } = ctx;
    const clearanceMargin = config.clearanceWidths * thickness;

    const centerBias =
        1 - Math.hypot(tipX - w / 2, tipY - h / 2) / (Math.hypot(w, h) * 0.5 + 1);
    score += centerBias * thickness * 0.35;

    // Survival over food: mute food pull when clearance (or other snakes) is tight.
    // Hunger raises threatenedFoodFloor so orbiting bots still chase apples.
    let foodScale = 1;
    if (minClear < clearanceMargin || minOtherClear < thickness * 3) {
        const muted = config.bodyAwayScale >= 1.5 ? 0 : 0.15;
        foodScale = Math.max(muted, config.threatenedFoodFloor);
    }

    if (foodTarget) {
        score += foodBiasScore(
            snake,
            heading,
            foodTarget,
            config,
            thickness,
            wrap,
            w,
            h,
            foodScale
        );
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
 * Opponent heads advance with constant heading each step (ghost projection).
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
    const lethalHead = ctx.thickness;

    let x = snake.path[0]!.x;
    let y = snake.path[0]!.y;
    let heading = snake.heading;
    let turnsApplied = 0;
    let ticksUntilTurn = 0;
    let traveled = 0;
    let minClear = Infinity;
    let minOtherClear = Infinity;
    let tipX = x;
    let tipY = y;
    const ghostHeads = initGhostHeads(ctx.others);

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
        advanceGhostHeads(ghostHeads, ctx.others, ctx);

        const { wall, body, head, otherClear, clear } = probeClearance(
            { x, y },
            snake,
            ctx,
            margin,
            ghostHeads
        );
        minClear = Math.min(minClear, clear);
        minOtherClear = Math.min(minOtherClear, otherClear);
        if (isLethalClearance(wall, body, head, ctx.wrap, lethalWall, lethalBody, lethalHead)) {
            // Keep real otherClear so wall-lethal arcs are not mistaken for snake threats.
            return {
                total: LETHAL_TOTAL,
                clear: LETHAL_TOTAL,
                otherClear: Number.isFinite(minOtherClear) ? minOtherClear : look,
                lethal: true
            };
        }
    }

    if (!Number.isFinite(minClear)) {
        minClear = look;
    }
    if (!Number.isFinite(minOtherClear)) {
        minOtherClear = look;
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
            minOtherClear,
            foodTarget,
            config,
            ctx
        ),
        clear: minClear,
        otherClear: minOtherClear,
        lethal: false
    };
}
