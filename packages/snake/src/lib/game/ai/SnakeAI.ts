import { normalizeAngle } from 'multiplayer-framework/shared';
import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { Point, SnakeEntity, SnakeState } from '$lib/game/entities/gameTypes';
import { distanceToPolylineSkippingNeck } from '$lib/game/simulation/geometry';
import { getAiConfig, type AiConfig } from './aiDifficultyConfig';
import { getStateRng, persistRngState } from './stateRng';

function angleDiff(from: number, to: number): number {
    return normalizeAngle(to - from);
}

function probePoint(head: Point, heading: number, distance: number): Point {
    return {
        x: head.x + Math.cos(heading) * distance,
        y: head.y + Math.sin(heading) * distance
    };
}

function wallClearance(
    point: Point,
    heading: number,
    look: number,
    w: number,
    h: number,
    wrap: boolean,
    margin: number
): number {
    if (wrap) return look;
    const tip = probePoint(point, heading, look);
    const toWall = Math.min(tip.x - margin, w - margin - tip.x, tip.y - margin, h - margin - tip.y);
    return Math.max(0, toWall);
}

function bodyClearance(
    point: Point,
    own: SnakeEntity,
    others: SnakeEntity[],
    thickness: number
): number {
    const neckSkip = SNAKE_CONSTANTS.NECK_GRACE_WIDTHS * thickness;
    let best = Infinity;

    const ownDist = distanceToPolylineSkippingNeck(point, own.path, neckSkip);
    best = Math.min(best, ownDist);

    for (const other of others) {
        if (!other.alive || other.slotIndex === own.slotIndex) continue;
        const d = distanceToPolylineSkippingNeck(point, other.path, thickness);
        best = Math.min(best, d);
    }

    return best;
}

/** Higher is safer / better. Negative means likely death. */
function scoreHeading(
    state: SnakeState,
    snake: SnakeEntity,
    heading: number,
    config: AiConfig,
    foodTarget: Point | null
): number {
    const thickness = state.gameplaySettings.snakeThickness;
    const look = config.lookAheadWidths * thickness;
    const margin = config.clearanceWidths * thickness;
    const head = snake.path[0]!;
    const tip = probePoint(head, heading, look);
    const mid = probePoint(head, heading, look * 0.5);

    const others = Object.values(state.snakes);
    const wrap = state.gameplaySettings.wrapBoard;
    const w = state.arenaWidth;
    const h = state.arenaHeight;

    const wallAtTip = wallClearance(head, heading, look, w, h, wrap, margin);
    const bodyAtMid = bodyClearance(mid, snake, others, thickness);
    const bodyAtTip = bodyClearance(tip, snake, others, thickness);
    const minBody = Math.min(bodyAtMid, bodyAtTip);

    if (!wrap && wallAtTip < margin * 0.25) return -1000;
    if (minBody < thickness * 0.85) return -1000;

    let score = Math.min(wallAtTip, minBody);

    const centerBias =
        1 - Math.hypot(tip.x - w / 2, tip.y - h / 2) / (Math.hypot(w, h) * 0.5 + 1);
    score += centerBias * thickness * 0.35;

    if (foodTarget) {
        const toFood = Math.atan2(foodTarget.y - head.y, foodTarget.x - head.x);
        const align = Math.cos(angleDiff(heading, toFood));
        const dist = Math.hypot(foodTarget.x - head.x, foodTarget.y - head.y);
        const near = Math.max(0, 1 - dist / (Math.max(w, h) * 0.75));
        score += align * config.foodBias * (8 + 12 * near) * thickness;
    }

    const keep = Math.cos(angleDiff(snake.heading, heading));
    score += keep * thickness * 1.5;

    return score;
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
    const turnRad = (state.gameplaySettings.turnAngleDegrees * Math.PI) / 180;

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

        const straight = snake.heading;
        const left = snake.heading - turnRad;
        const right = snake.heading + turnRad;

        const scoreStraight = scoreHeading(state, snake, straight, config, food);
        const scoreLeft = scoreHeading(state, snake, left, config, food);
        const scoreRight = scoreHeading(state, snake, right, config, food);

        const emergency = scoreStraight < 0 && (scoreLeft >= 0 || scoreRight >= 0);

        let bestDir: -1 | 0 | 1 = 0;
        let bestScore = scoreStraight;

        if (scoreLeft > bestScore) {
            bestScore = scoreLeft;
            bestDir = -1;
        }
        if (scoreRight > bestScore) {
            bestScore = scoreRight;
            bestDir = 1;
        }

        const turnMargin = state.gameplaySettings.snakeThickness * 2.5;
        const worthTurning = bestDir !== 0 && bestScore > scoreStraight + turnMargin;

        if (emergency) {
            if (scoreLeft >= scoreRight && scoreLeft > scoreStraight) {
                snake.heading = left;
            } else if (scoreRight > scoreStraight) {
                snake.heading = right;
            }
            snake.aiTurnCooldown = Math.ceil(config.minTicksBetweenTurns * 0.5);
            continue;
        }

        if ((snake.aiTurnCooldown ?? 0) > 0) {
            continue;
        }

        if (worthTurning) {
            snake.heading += bestDir * turnRad;
            snake.aiTurnCooldown = config.minTicksBetweenTurns;
        } else if (
            scoreStraight >= 0 &&
            rng.chance(config.noiseChance) &&
            Math.max(scoreLeft, scoreRight) >= 0
        ) {
            const dir: -1 | 1 = scoreLeft >= scoreRight ? -1 : 1;
            const exploreScore = dir === -1 ? scoreLeft : scoreRight;
            if (exploreScore >= scoreStraight - turnMargin * 0.25) {
                snake.heading += dir * turnRad;
                snake.aiTurnCooldown = config.minTicksBetweenTurns;
            }
        }
    }

    persistRngState(state, rng);
}
