import type { AiDifficulty, SnakeEntity, SnakeState } from '$lib/game/entities/gameTypes';
import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { getAiConfig, type AiConfig } from './aiDifficultyConfig';
import { bodyAwayBonus, wallAwayBonus } from './clearance';
import { nextTurnIsImmediateSuicide } from './probe';
import {
    emergencyCooldownTicks,
    maxPlanTurns,
    nearestFood,
    scoreCommittedTurn,
    turnMargin,
    type TurnScore
} from './scoring';

type Dir = -1 | 0 | 1;

function scorePlans(
    state: SnakeState,
    snake: SnakeEntity,
    turnRad: number,
    config: AiConfig,
    food: ReturnType<typeof nearestFood>,
    emergCd: number,
    planTurns: number
): { straight: TurnScore; left: TurnScore; right: TurnScore } {
    return {
        straight: scoreCommittedTurn(state, snake, 0, turnRad, config, food, emergCd, planTurns),
        left: scoreCommittedTurn(state, snake, -1, turnRad, config, food, emergCd, planTurns),
        right: scoreCommittedTurn(state, snake, 1, turnRad, config, food, emergCd, planTurns)
    };
}

function pickBestDir(
    straight: TurnScore,
    left: TurnScore,
    right: TurnScore
): { bestDir: Dir; bestScore: number } {
    let bestDir: Dir = 0;
    let bestScore = straight.total;
    if (left.total > bestScore) {
        bestScore = left.total;
        bestDir = -1;
    }
    if (right.total > bestScore) {
        bestScore = right.total;
        bestDir = 1;
    }
    return { bestDir, bestScore };
}

/**
 * Prefer the first-step heading that points away from the nearest wall, then
 * other snake, when left/right arc scores are close.
 */
function breakAwayTie(
    state: SnakeState,
    snake: SnakeEntity,
    head: { x: number; y: number },
    turnRad: number,
    thickness: number,
    bodyAwayScale: number,
    left: TurnScore,
    right: TurnScore,
    bestDir: Dir,
    bestScore: number
): { bestDir: Dir; bestScore: number } {
    if (left.lethal || right.lethal) return { bestDir, bestScore };
    if (Math.abs(left.total - right.total) >= thickness * 3) return { bestDir, bestScore };

    const { wrapBoard, arenaWidth: w, arenaHeight: h } = state.gameplaySettings;
    const leftHeading = snake.heading - turnRad;
    const rightHeading = snake.heading + turnRad;

    const leftWall = wallAwayBonus(head.x, head.y, leftHeading, w, h, wrapBoard, thickness);
    const rightWall = wallAwayBonus(head.x, head.y, rightHeading, w, h, wrapBoard, thickness);
    if (leftWall > rightWall + 1e-6) return { bestDir: -1, bestScore: left.total };
    if (rightWall > leftWall + 1e-6) return { bestDir: 1, bestScore: right.total };

    const others = Object.values(state.snakes);
    const wrapOpts = wrapBoard ? { wrapWidth: w, wrapHeight: h } : undefined;
    const leftBody =
        bodyAwayBonus(head, leftHeading, snake, others, thickness, wrapOpts) * bodyAwayScale;
    const rightBody =
        bodyAwayBonus(head, rightHeading, snake, others, thickness, wrapOpts) * bodyAwayScale;
    if (leftBody > rightBody + 1e-6) return { bestDir: -1, bestScore: left.total };
    if (rightBody > leftBody + 1e-6) return { bestDir: 1, bestScore: right.total };
    return { bestDir, bestScore };
}

function resolvePivotDir(
    needsPivot: boolean,
    bestDir: Dir,
    commitDir: -1 | 1 | undefined
): -1 | 1 | 0 {
    if (!needsPivot) return bestDir;
    if (commitDir != null) return commitDir;
    if (bestDir === -1 || bestDir === 1) return bestDir;
    return 0;
}

function applyTurn(
    state: SnakeState,
    snake: SnakeEntity,
    dir: -1 | 1,
    turnRad: number,
    cooldown: number
): boolean {
    if (nextTurnIsImmediateSuicide(state, snake, dir, turnRad)) return false;
    snake.heading += dir * turnRad;
    snake.aiTurnCooldown = cooldown;
    return true;
}

function tryEmergencyPivot(
    state: SnakeState,
    snake: SnakeEntity,
    pivotDir: -1 | 1 | 0,
    turnRad: number,
    emergCd: number,
    lethal: boolean,
    onCooldown: boolean
): boolean {
    if (!(pivotDir !== 0 && (lethal || !onCooldown))) return false;
    if (!applyTurn(state, snake, pivotDir, turnRad, emergCd)) {
        snake.aiCommitDir = undefined;
        return false;
    }
    snake.aiCommitDir = pivotDir;
    return true;
}

function tryVoluntaryOrNoise(
    state: SnakeState,
    snake: SnakeEntity,
    turnRad: number,
    config: AiConfig,
    thickness: number,
    turnAngleDegrees: number,
    bestDir: Dir,
    bestScore: number,
    straight: TurnScore,
    left: TurnScore,
    right: TurnScore,
    rng: RandomNumberGenerator
): void {
    const margin = turnMargin(thickness, turnAngleDegrees);
    const worthTurning = bestDir !== 0 && bestScore > straight.total + margin;

    if (worthTurning && (bestDir === -1 || bestDir === 1)) {
        applyTurn(state, snake, bestDir, turnRad, config.minTicksBetweenTurns);
        return;
    }

    if (
        straight.lethal ||
        !rng.chance(config.noiseChance) ||
        Math.max(left.total, right.total) < 0
    ) {
        return;
    }

    const dir: -1 | 1 = left.total >= right.total ? -1 : 1;
    const exploreScore = dir === -1 ? left : right;
    if (
        exploreScore.lethal ||
        exploreScore.total < straight.total - margin * 0.25
    ) {
        return;
    }
    applyTurn(state, snake, dir, turnRad, config.minTicksBetweenTurns);
}

/** Decide and apply one AI turn for a living bot snake. */
export function decideAiTurn(
    state: SnakeState,
    snake: SnakeEntity,
    difficulty: AiDifficulty | undefined,
    turnAngleDegrees: number,
    turnRad: number,
    rng: RandomNumberGenerator
): void {
    const cooldown = snake.aiTurnCooldown ?? 0;
    if (cooldown > 0) {
        snake.aiTurnCooldown = cooldown - 1;
    }

    const config = getAiConfig(difficulty ?? 'easy');
    const head = snake.path[0]!;
    const food = nearestFood(state, head);
    const planTurns = maxPlanTurns(config, turnAngleDegrees);
    const emergCd = emergencyCooldownTicks(config, turnAngleDegrees);
    const { straight, left, right } = scorePlans(
        state,
        snake,
        turnRad,
        config,
        food,
        emergCd,
        planTurns
    );

    let { bestDir, bestScore } = pickBestDir(straight, left, right);
    const thickness = state.gameplaySettings.snakeThickness;
    ({ bestDir, bestScore } = breakAwayTie(
        state,
        snake,
        head,
        turnRad,
        thickness,
        config.bodyAwayScale,
        left,
        right,
        bestDir,
        bestScore
    ));

    const clearanceMargin = config.clearanceWidths * thickness;
    const lethal = straight.lethal;
    const needsPivot =
        straight.clear < clearanceMargin &&
        (bestDir !== 0 || snake.aiCommitDir != null) &&
        Math.max(bestScore, left.total, right.total) > straight.total + thickness * 0.25;

    const pivotDir = resolvePivotDir(needsPivot, bestDir, snake.aiCommitDir);
    const onCooldown = (snake.aiTurnCooldown ?? 0) > 0;

    if (needsPivot && tryEmergencyPivot(state, snake, pivotDir, turnRad, emergCd, lethal, onCooldown)) {
        return;
    }

    if (!needsPivot) {
        snake.aiCommitDir = undefined;
    }

    if (onCooldown) return;

    tryVoluntaryOrNoise(
        state,
        snake,
        turnRad,
        config,
        thickness,
        turnAngleDegrees,
        bestDir,
        bestScore,
        straight,
        left,
        right,
        rng
    );
}
