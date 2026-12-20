import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { AiDifficulty, SnakeEntity, SnakeState } from '#lib/game/entities/gameTypes.js';
import { stalemateHungerScale } from '#lib/game/simulation/progress.js';
import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { adjustConfigForHunger, getAiConfig, type AiConfig } from './aiDifficultyConfig';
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

function scoreForDir(dir: Dir, left: TurnScore, right: TurnScore, straight: TurnScore): TurnScore {
    if (dir === -1) return left;
    if (dir === 1) return right;
    return straight;
}

/**
 * Sticky commit helps wall escapes, but must yield when another plan is clearly
 * safer vs other snakes (or substantially higher score).
 */
function resolvePivotDir(
    needsPivot: boolean,
    bestDir: Dir,
    commitDir: -1 | 1 | undefined,
    left: TurnScore,
    right: TurnScore,
    straight: TurnScore,
    thickness: number
): -1 | 1 | 0 {
    if (!needsPivot) return bestDir;

    if (commitDir != null && bestDir !== 0 && bestDir !== commitDir) {
        const commitScore = scoreForDir(commitDir, left, right, straight);
        const bestScore = scoreForDir(bestDir, left, right, straight);
        // Only break sticky wall/arc commits when the committed arc is actually
        // snake-threatened (not merely wall-lethal) and the alternate is clearer.
        const commitThreatened =
            !commitScore.lethal &&
            Number.isFinite(commitScore.otherClear) &&
            commitScore.otherClear < thickness * 4;
        const saferVsSnakes =
            commitThreatened &&
            !bestScore.lethal &&
            bestScore.otherClear > commitScore.otherClear + thickness * 0.25;
        if (saferVsSnakes) {
            return bestDir;
        }
        return commitDir;
    }

    if (commitDir != null) return commitDir;
    if (bestDir === -1 || bestDir === 1) return bestDir;
    return 0;
}

/** Max consecutive same-dir turns before a pause — blocks ~90°+ self curls into the neck. */
function maxSameDirStepsForAngle(config: AiConfig, turnAngleDegrees: number): number {
    const byHorizon = maxPlanTurns(config, turnAngleDegrees);
    const byReverse = Math.max(1, Math.floor(90 / Math.max(1, turnAngleDegrees)));
    return Math.min(byHorizon, byReverse);
}

/**
 * Straight ticks needed before another same-dir turn is safe (neck out of the turn arc).
 * Without this, cooldown + one idle tick wiped chain memory and L–idle–L curled into the head.
 */
function sameDirClearTicks(state: SnakeState, thickness: number, config: AiConfig): number {
    const step = Math.max(
        1e-6,
        state.gameplaySettings.speedUnitsPerSec * (SNAKE_CONSTANTS.TICK_MS / 1000)
    );
    const byDistance = Math.ceil((thickness * 4) / step);
    return Math.max(config.minTicksBetweenTurns + 2, byDistance);
}

/** Cap on signed net turn (degrees). Blocks spaced same-dir spirals into the neck. */
const CURL_SOFT_DEG = 100;

function wouldExceedCurl(
    snake: SnakeEntity,
    dir: -1 | 1,
    turnAngleDegrees: number
): boolean {
    const next = (snake.aiCurlDegrees ?? 0) + dir * turnAngleDegrees;
    return Math.abs(next) > CURL_SOFT_DEG;
}

function decayCurl(snake: SnakeEntity, step: number, thickness: number): void {
    const curl = snake.aiCurlDegrees ?? 0;
    if (curl === 0) return;
    // Unwind ~90° of curl per 12 body-widths of straight travel (slow — blocks spaced spirals).
    const decay = (step / (thickness * 12)) * CURL_SOFT_DEG;
    if (curl > 0) snake.aiCurlDegrees = Math.max(0, curl - decay);
    else snake.aiCurlDegrees = Math.min(0, curl + decay);
    if (snake.aiCurlDegrees === 0) snake.aiCurlDegrees = undefined;
}

function noteStraightTick(
    snake: SnakeEntity,
    clearAfter: number,
    step: number,
    thickness: number
): void {
    decayCurl(snake, step, thickness);
    const n = (snake.aiStraightSinceTurn ?? 0) + 1;
    snake.aiStraightSinceTurn = n;
    if (n < clearAfter) return;
    snake.aiCommitSteps = undefined;
    snake.aiRecentTurnDir = undefined;
    snake.aiStraightSinceTurn = undefined;
}

/**
 * Reject same-direction turn chains that reverse into the body (esp. 60–80°).
 * Counts voluntary + emergency turns. `allowExtra` lets wall escapes continue
 * when straight is already lethal.
 */
function wouldExceedSameDirChain(
    snake: SnakeEntity,
    dir: -1 | 1,
    maxSteps: number,
    allowExtra: boolean
): boolean {
    const steps = snake.aiRecentTurnDir === dir ? (snake.aiCommitSteps ?? 0) + 1 : 1;
    if (steps <= maxSteps) return false;
    return !allowExtra;
}

function applyTurn(
    state: SnakeState,
    snake: SnakeEntity,
    dir: -1 | 1,
    turnRad: number,
    turnAngleDegrees: number,
    cooldown: number,
    maxSameDirSteps: number,
    allowExtraSameDir = false
): boolean {
    if (wouldExceedSameDirChain(snake, dir, maxSameDirSteps, allowExtraSameDir)) return false;
    // Curl budget is hard — wall escapes must reverse or hold, not spiral into the neck.
    if (wouldExceedCurl(snake, dir, turnAngleDegrees)) return false;
    if (nextTurnIsImmediateSuicide(state, snake, dir, turnRad)) return false;
    const steps = snake.aiRecentTurnDir === dir ? (snake.aiCommitSteps ?? 0) + 1 : 1;
    snake.heading += dir * turnRad;
    snake.aiTurnCooldown = cooldown;
    snake.aiRecentTurnDir = dir;
    snake.aiCommitSteps = steps;
    snake.aiStraightSinceTurn = 0;
    snake.aiCurlDegrees = (snake.aiCurlDegrees ?? 0) + dir * turnAngleDegrees;
    return true;
}

function tryEmergencyPivot(
    state: SnakeState,
    snake: SnakeEntity,
    pivotDir: -1 | 1 | 0,
    turnRad: number,
    turnAngleDegrees: number,
    emergCd: number,
    allowThroughCooldown: boolean,
    onCooldown: boolean,
    maxSameDirSteps: number,
    straightLethal: boolean
): boolean {
    if (pivotDir === 0) return false;
    if (onCooldown && !allowThroughCooldown) return false;
    if (
        !applyTurn(
            state,
            snake,
            pivotDir,
            turnRad,
            turnAngleDegrees,
            emergCd,
            maxSameDirSteps,
            straightLethal
        )
    ) {
        // Drop sticky commit only — keep recent-turn chain so the cap still applies.
        if (snake.aiCommitDir === pivotDir) {
            snake.aiCommitDir = undefined;
        }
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
): boolean {
    const margin = turnMargin(thickness, turnAngleDegrees);
    const worthTurning = bestDir !== 0 && bestScore > straight.total + margin;

    const maxSameDirSteps = maxSameDirStepsForAngle(config, turnAngleDegrees);

    if (worthTurning && (bestDir === -1 || bestDir === 1)) {
        if (
            applyTurn(
                state,
                snake,
                bestDir,
                turnRad,
                turnAngleDegrees,
                config.minTicksBetweenTurns,
                maxSameDirSteps
            )
        ) {
            snake.aiCommitDir = undefined;
            return true;
        }
        return false;
    }

    if (
        straight.lethal ||
        !rng.chance(config.noiseChance) ||
        Math.max(left.total, right.total) < 0
    ) {
        return false;
    }

    const dir: -1 | 1 = left.total >= right.total ? -1 : 1;
    const exploreScore = dir === -1 ? left : right;
    if (
        exploreScore.lethal ||
        exploreScore.total < straight.total - margin * 0.25
    ) {
        return false;
    }
    if (
        applyTurn(
            state,
            snake,
            dir,
            turnRad,
            turnAngleDegrees,
            config.minTicksBetweenTurns,
            maxSameDirSteps
        )
    ) {
        snake.aiCommitDir = undefined;
        return true;
    }
    return false;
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

    const config = adjustConfigForHunger(
        getAiConfig(difficulty ?? 'easy'),
        stalemateHungerScale(state)
    );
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
    const snakeThreat = straight.otherClear < clearanceMargin;
    const needsPivot =
        straight.clear < clearanceMargin &&
        (bestDir !== 0 || snake.aiCommitDir != null) &&
        Math.max(bestScore, left.total, right.total) > straight.total + thickness * 0.25;

    const pivotDir = resolvePivotDir(
        needsPivot,
        bestDir,
        snake.aiCommitDir,
        left,
        right,
        straight,
        thickness
    );

    const onCooldown = (snake.aiTurnCooldown ?? 0) > 0;
    // Hard: soft emergency vs other snakes can fire through emergCd (walls still gated).
    const allowThroughCooldown =
        lethal || (difficulty === 'hard' && snakeThreat);
    const maxSameDirSteps = maxSameDirStepsForAngle(config, turnAngleDegrees);
    const clearAfter = sameDirClearTicks(state, thickness, config);
    const step = Math.max(
        1e-6,
        state.gameplaySettings.speedUnitsPerSec * (SNAKE_CONSTANTS.TICK_MS / 1000)
    );

    if (
        needsPivot &&
        tryEmergencyPivot(
            state,
            snake,
            pivotDir,
            turnRad,
            turnAngleDegrees,
            emergCd,
            allowThroughCooldown,
            onCooldown,
            maxSameDirSteps,
            lethal
        )
    ) {
        return;
    }

    if (!needsPivot) {
        snake.aiCommitDir = undefined;
    }

    if (onCooldown) {
        noteStraightTick(snake, clearAfter, step, thickness);
        return;
    }

    const turned = tryVoluntaryOrNoise(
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

    // Keep same-dir memory across brief straight stretches so L–idle–L cannot curl into the neck.
    if (!turned) {
        noteStraightTick(snake, clearAfter, step, thickness);
    }
}
