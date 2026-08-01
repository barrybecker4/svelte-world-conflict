import { normalizeAngle } from 'multiplayer-framework/shared';
import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { Point, SnakeEntity, SnakeState } from '$lib/game/entities/gameTypes';
import {
    distanceToPolylineSkippingNeck,
    wrapPoint,
    type PolylineDistanceOptions
} from '$lib/game/simulation/geometry';
import { getAiConfig, type AiConfig } from './aiDifficultyConfig';
import { getStateRng, persistRngState } from './stateRng';

function angleDiff(from: number, to: number): number {
    return normalizeAngle(to - from);
}

function wallClearanceAtPoint(
    point: Point,
    w: number,
    h: number,
    wrap: boolean,
    margin: number
): number {
    if (wrap) return Infinity;
    const toWall = Math.min(point.x - margin, w - margin - point.x, point.y - margin, h - margin - point.y);
    return Math.max(0, toWall);
}

function bodyClearance(
    point: Point,
    own: SnakeEntity,
    others: SnakeEntity[],
    thickness: number,
    wrapOpts?: PolylineDistanceOptions
): number {
    const neckSkip = SNAKE_CONSTANTS.NECK_GRACE_WIDTHS * thickness;
    let best = Infinity;

    const ownDist = distanceToPolylineSkippingNeck(point, own.path, neckSkip, wrapOpts);
    best = Math.min(best, ownDist);

    for (const other of others) {
        if (!other.alive || other.slotIndex === own.slotIndex) continue;
        const d = distanceToPolylineSkippingNeck(point, other.path, thickness, wrapOpts);
        best = Math.min(best, d);
    }

    return best;
}

function maxPlanTurns(config: AiConfig, turnAngleDegrees: number): number {
    const angle = Math.max(1, turnAngleDegrees);
    return Math.min(9, Math.ceil(config.planHorizonDegrees / angle));
}

function emergencyCooldownTicks(config: AiConfig, turnAngleDegrees: number): number {
    return Math.max(1, Math.ceil(config.minTicksBetweenTurns * 0.5 * (turnAngleDegrees / 90)));
}

function turnMargin(thickness: number, turnAngleDegrees: number): number {
    return thickness * 2.5 * (turnAngleDegrees / 90);
}

/** Reward headings that point away from the nearest wall when close to an edge. */
function wallAwayBonus(
    x: number,
    y: number,
    heading: number,
    w: number,
    h: number,
    wrap: boolean,
    thickness: number
): number {
    if (wrap) return 0;
    const distL = x;
    const distR = w - x;
    const distB = y;
    const distT = h - y;
    const minDist = Math.min(distL, distR, distB, distT);
    if (minDist > thickness * 8) return 0;

    let nx = 0;
    let ny = 0;
    if (minDist === distL) nx = 1;
    else if (minDist === distR) nx = -1;
    else if (minDist === distB) ny = 1;
    else ny = -1;

    const away = Math.cos(heading) * nx + Math.sin(heading) * ny;
    return away * thickness * 5;
}

/** Clearance-only lethality is separate from preference biases (food can be negative). */
type TurnScore = { total: number; clear: number; lethal: boolean };

const LETHAL_TOTAL = -1000;

/**
 * Score a committed turn plan: apply ±turnRad every emergencyGap ticks for up to
 * maxPlanTurns, then continue straight. Samples clearance along the polyline.
 */
function scoreCommittedTurn(
    state: SnakeState,
    snake: SnakeEntity,
    dir: -1 | 0 | 1,
    turnRad: number,
    config: AiConfig,
    foodTarget: Point | null,
    emergencyGap: number,
    planTurns: number
): TurnScore {
    const thickness = state.gameplaySettings.snakeThickness;
    const look = config.lookAheadWidths * thickness;
    const margin = config.clearanceWidths * thickness;
    const wrap = state.gameplaySettings.wrapBoard;
    const w = state.arenaWidth;
    const h = state.arenaHeight;
    const others = Object.values(state.snakes);
    const step = Math.max(1e-6, state.gameplaySettings.speedUnitsPerSec * (SNAKE_CONSTANTS.TICK_MS / 1000));

    let x = snake.path[0]!.x;
    let y = snake.path[0]!.y;
    let heading = snake.heading;
    let turnsApplied = 0;
    let ticksUntilTurn = 0; // apply first turn immediately when dir !== 0
    let traveled = 0;
    let minClear = Infinity;
    let tipX = x;
    let tipY = y;

    const lethalWall = margin * 0.25;
    const lethalBody = thickness * 0.85;

    while (traveled < look) {
        if (dir !== 0 && turnsApplied < planTurns && ticksUntilTurn <= 0) {
            heading += dir * turnRad;
            turnsApplied += 1;
            ticksUntilTurn = emergencyGap;
        }

        x += Math.cos(heading) * step;
        y += Math.sin(heading) * step;
        if (wrap) {
            const wrapped = wrapPoint({ x, y }, w, h);
            x = wrapped.x;
            y = wrapped.y;
        }
        traveled += step;
        ticksUntilTurn -= 1;
        tipX = x;
        tipY = y;

        const point = { x, y };
        const wall = wallClearanceAtPoint(point, w, h, wrap, margin);
        const wrapOpts = wrap ? { wrapWidth: w, wrapHeight: h } : undefined;
        const body = bodyClearance(point, snake, others, thickness, wrapOpts);
        const clear = Math.min(wall, body);

        if (!wrap && wall < lethalWall) {
            return { total: LETHAL_TOTAL, clear: LETHAL_TOTAL, lethal: true };
        }
        if (body < lethalBody) {
            return { total: LETHAL_TOTAL, clear: LETHAL_TOTAL, lethal: true };
        }

        minClear = Math.min(minClear, clear);
    }

    if (!Number.isFinite(minClear)) {
        minClear = look;
    }

    let score = minClear;

    const centerBias =
        1 - Math.hypot(tipX - w / 2, tipY - h / 2) / (Math.hypot(w, h) * 0.5 + 1);
    score += centerBias * thickness * 0.35;

    if (foodTarget) {
        const head = snake.path[0]!;
        const toFood = Math.atan2(foodTarget.y - head.y, foodTarget.x - head.x);
        const align = Math.cos(angleDiff(heading, toFood));
        const dist = Math.hypot(foodTarget.x - head.x, foodTarget.y - head.y);
        const near = Math.max(0, 1 - dist / (Math.max(w, h) * 0.75));
        score += align * config.foodBias * (8 + 12 * near) * thickness;
    }

    // Prefer staying straight when plans are otherwise similar.
    const keep = dir === 0 ? 1 : Math.cos(turnRad);
    score += keep * thickness * 1.5;

    // Prefer finishing pointed away from the nearest wall (stops pivot oscillation).
    score += wallAwayBonus(snake.path[0]!.x, snake.path[0]!.y, heading, w, h, wrap, thickness);

    return { total: score, clear: minClear, lethal: false };
}

/**
 * True if applying one turn now would collide within a short horizon.
 * Uses a short look so multi-step wall escapes are not blocked, while still
 * catching immediate 180° reverses into the neck/body.
 */
function nextTurnIsImmediateSuicide(
    state: SnakeState,
    snake: SnakeEntity,
    dir: -1 | 1,
    turnRad: number
): boolean {
    const thickness = state.gameplaySettings.snakeThickness;
    const wrap = state.gameplaySettings.wrapBoard;
    const w = state.arenaWidth;
    const h = state.arenaHeight;
    const others = Object.values(state.snakes);
    const step = Math.max(1e-6, state.gameplaySettings.speedUnitsPerSec * (SNAKE_CONSTANTS.TICK_MS / 1000));
    const look = thickness * 2.5;
    const margin = thickness * 0.5;
    const lethalWall = margin * 0.25;
    const lethalBody = thickness * 0.85;

    let x = snake.path[0]!.x;
    let y = snake.path[0]!.y;
    let heading = snake.heading + dir * turnRad;
    let traveled = 0;

    while (traveled < look) {
        x += Math.cos(heading) * step;
        y += Math.sin(heading) * step;
        if (wrap) {
            const wrapped = wrapPoint({ x, y }, w, h);
            x = wrapped.x;
            y = wrapped.y;
        }
        traveled += step;

        const point = { x, y };
        const wall = wallClearanceAtPoint(point, w, h, wrap, margin);
        const wrapOpts = wrap ? { wrapWidth: w, wrapHeight: h } : undefined;
        const body = bodyClearance(point, snake, others, thickness, wrapOpts);

        if (!wrap && wall < lethalWall) return true;
        if (body < lethalBody) return true;
    }
    return false;
}

function nearestFood(state: SnakeState, head: Point): Point | null {
    if (state.foods.length === 0) return null;
    let best = state.foods[0]!;
    let bestD = Infinity;
    for (const food of state.foods) {
        const d = Math.hypot(food.x - head.x, food.y - head.y);
        if (d < bestD) {
            bestD = d;
            best = food;
        }
    }
    return best;
}

/** AI applies discrete turns; prefers straight and avoids self-collision. */
export function processSnakeAI(state: SnakeState): void {
    if (state.phase !== 'playing') return;

    const rng = getStateRng(state);
    const turnAngleDegrees = state.gameplaySettings.turnAngleDegrees;
    const turnRad = (turnAngleDegrees * Math.PI) / 180;

    for (const player of state.players) {
        if (!player.isAI) continue;
        const snake = state.snakes[player.slotIndex];
        if (!snake?.alive) continue;

        const config = getAiConfig(player.difficulty ?? 'easy');
        const cooldown = snake.aiTurnCooldown ?? 0;
        if (cooldown > 0) {
            snake.aiTurnCooldown = cooldown - 1;
        }

        const head = snake.path[0]!;
        const food = nearestFood(state, head);
        const planTurns = maxPlanTurns(config, turnAngleDegrees);
        const emergCd = emergencyCooldownTicks(config, turnAngleDegrees);

        const straight = scoreCommittedTurn(
            state,
            snake,
            0,
            turnRad,
            config,
            food,
            emergCd,
            planTurns
        );
        const left = scoreCommittedTurn(
            state,
            snake,
            -1,
            turnRad,
            config,
            food,
            emergCd,
            planTurns
        );
        const right = scoreCommittedTurn(
            state,
            snake,
            1,
            turnRad,
            config,
            food,
            emergCd,
            planTurns
        );

        let bestDir: -1 | 0 | 1 = 0;
        let bestScore = straight.total;

        if (left.total > bestScore) {
            bestScore = left.total;
            bestDir = -1;
        }
        if (right.total > bestScore) {
            bestScore = right.total;
            bestDir = 1;
        }

        // Prefer the first-step heading that points away from the nearest wall
        // when left/right arc scores are close (avoids optimistic long-way arcs).
        const thickness = state.gameplaySettings.snakeThickness;
        if (
            !left.lethal &&
            !right.lethal &&
            Math.abs(left.total - right.total) < thickness * 3
        ) {
            const wrap = state.gameplaySettings.wrapBoard;
            const leftAway = wallAwayBonus(
                head.x,
                head.y,
                snake.heading - turnRad,
                state.arenaWidth,
                state.arenaHeight,
                wrap,
                thickness
            );
            const rightAway = wallAwayBonus(
                head.x,
                head.y,
                snake.heading + turnRad,
                state.arenaWidth,
                state.arenaHeight,
                wrap,
                thickness
            );
            if (leftAway > rightAway + 1e-6) {
                bestDir = -1;
                bestScore = left.total;
            } else if (rightAway > leftAway + 1e-6) {
                bestDir = 1;
                bestScore = right.total;
            }
        }

        const clearanceMargin = config.clearanceWidths * thickness;
        // Lethal: actual collision probe failure (not food-biased total < 0).
        // Soft: keep pivoting until clearance is comfortable, but honor emergCd
        // so acute angles do not spin 360°.
        const lethal = straight.lethal;
        const needsPivot =
            straight.clear < clearanceMargin &&
            (bestDir !== 0 || snake.aiCommitDir != null) &&
            Math.max(bestScore, left.total, right.total) > straight.total + thickness * 0.25;

        // Sticky commit: once escaping, keep turning the same way until clear.
        // Re-planning each tick otherwise oscillates on optimistic opposite arcs.
        let pivotDir: -1 | 1 | 0 = bestDir;
        if (needsPivot) {
            if (snake.aiCommitDir != null) {
                pivotDir = snake.aiCommitDir;
            } else if (bestDir === -1 || bestDir === 1) {
                pivotDir = bestDir;
            }
        }

        const margin = turnMargin(thickness, turnAngleDegrees);
        const worthTurning = bestDir !== 0 && bestScore > straight.total + margin;
        const onCooldown = (snake.aiTurnCooldown ?? 0) > 0;

        if (needsPivot && pivotDir !== 0 && (lethal || !onCooldown)) {
            // Block sticky/emergency turns that reverse straight into the body,
            // without using the long look-ahead (that falsely blocks wall arcs).
            if (nextTurnIsImmediateSuicide(state, snake, pivotDir, turnRad)) {
                snake.aiCommitDir = undefined;
            } else {
                snake.heading += pivotDir * turnRad;
                snake.aiTurnCooldown = emergCd;
                snake.aiCommitDir = pivotDir;
                continue;
            }
        }

        if (!needsPivot) {
            snake.aiCommitDir = undefined;
        }

        if (onCooldown) {
            continue;
        }

        if (worthTurning) {
            if (bestDir === -1 || bestDir === 1) {
                if (!nextTurnIsImmediateSuicide(state, snake, bestDir, turnRad)) {
                    snake.heading += bestDir * turnRad;
                    snake.aiTurnCooldown = config.minTicksBetweenTurns;
                }
            }
        } else if (
            !straight.lethal &&
            rng.chance(config.noiseChance) &&
            Math.max(left.total, right.total) >= 0
        ) {
            const dir: -1 | 1 = left.total >= right.total ? -1 : 1;
            const exploreScore = dir === -1 ? left : right;
            if (
                !exploreScore.lethal &&
                exploreScore.total >= straight.total - margin * 0.25 &&
                !nextTurnIsImmediateSuicide(state, snake, dir, turnRad)
            ) {
                snake.heading += dir * turnRad;
                snake.aiTurnCooldown = config.minTicksBetweenTurns;
            }
        }
    }

    persistRngState(state, rng);
}
