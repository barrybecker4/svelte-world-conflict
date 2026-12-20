import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { DeathCause, Point, SnakeEntity, SnakeState } from '#lib/game/entities/gameTypes.js';
import {
    createPathBreak,
    distanceToPolylineSkippingNeck,
    isPathBreak,
    pointDistance,
    pointMidpoint,
    wrapPoint
} from './geometry';
import { noteRoundProgress } from './progress';

function impactPoint(snake: SnakeEntity, override?: Point): Point {
    if (override) return { x: override.x, y: override.y };
    const head = snake.path[0];
    if (!head || isPathBreak(head)) {
        throw new Error(`killSnake: snake ${snake.slotIndex} has no head for impact point`);
    }
    return { x: head.x, y: head.y };
}

export function killSnake(
    state: SnakeState,
    snake: SnakeEntity,
    cause: DeathCause = 'self',
    point?: Point
): void {
    if (!snake.alive) return;
    snake.alive = false;
    snake.fadeTicksRemaining = SNAKE_CONSTANTS.FADE_SECONDS * SNAKE_CONSTANTS.TICK_RATE_HZ;
    if (!state.eliminated.includes(snake.slotIndex)) {
        state.eliminated.push(snake.slotIndex);
    }
    if (!state.deathInfo) state.deathInfo = {};
    const at = impactPoint(snake, point);
    state.deathInfo[snake.slotIndex] = { cause, x: at.x, y: at.y };
    noteRoundProgress(state);
}

export function applyWallOrWrap(state: SnakeState, snake: SnakeEntity): void {
    const head = snake.path[0];
    if (!head || isPathBreak(head)) return;
    const r = state.gameplaySettings.snakeThickness / 2;
    const { arenaWidth: w, arenaHeight: h, wrapBoard } = state.gameplaySettings;

    if (wrapBoard) {
        const wrapped = wrapPoint(head, w, h);
        if (wrapped.x !== head.x || wrapped.y !== head.y) {
            head.x = wrapped.x;
            head.y = wrapped.y;
            if (!snake.path[1] || !isPathBreak(snake.path[1])) {
                snake.path.splice(1, 0, createPathBreak());
            }
        }
        return;
    }

    if (head.x - r < 0 || head.x + r > w || head.y - r < 0 || head.y + r > h) {
        killSnake(state, snake, 'wall');
    }
}

function headsCollide(
    a: SnakeEntity,
    b: SnakeEntity,
    thickness: number,
    wrap: boolean,
    w: number,
    h: number
): boolean {
    const ha = a.path[0];
    const hb = b.path[0];
    if (!ha || !hb || isPathBreak(ha) || isPathBreak(hb)) return false;
    return pointDistance(ha, hb, wrap, w, h) < thickness;
}

function headHitsBody(
    headSnake: SnakeEntity,
    bodySnake: SnakeEntity,
    thickness: number,
    wrap: boolean,
    w: number,
    h: number
): boolean {
    const head = headSnake.path[0];
    if (!head || isPathBreak(head) || bodySnake.path.length < 2) return false;

    const skip =
        headSnake.slotIndex === bodySnake.slotIndex
            ? SNAKE_CONSTANTS.NECK_GRACE_WIDTHS * thickness
            : thickness;

    const d = distanceToPolylineSkippingNeck(
        head,
        bodySnake.path,
        skip,
        wrap ? { wrapWidth: w, wrapHeight: h } : undefined
    );
    return d < thickness;
}

function livingSnakes(state: SnakeState): SnakeEntity[] {
    return Object.values(state.snakes).filter(s => s.alive);
}

function headOnVictims(
    a: SnakeEntity,
    b: SnakeEntity,
    mode: SnakeState['gameplaySettings']['headOnMode']
): SnakeEntity[] {
    if (mode === 'mutual') return [a, b];
    if (a.length > b.length) return [b];
    if (b.length > a.length) return [a];
    return [a, b];
}

function resolveHeadOnKills(state: SnakeState, living: SnakeEntity[]): void {
    const thickness = state.gameplaySettings.snakeThickness;
    const wrap = state.gameplaySettings.wrapBoard;
    const w = state.gameplaySettings.arenaWidth;
    const h = state.gameplaySettings.arenaHeight;
    const headOnKill = new Map<number, Point>();

    for (let i = 0; i < living.length; i++) {
        for (let j = i + 1; j < living.length; j++) {
            const a = living[i]!;
            const b = living[j]!;
            if (!headsCollide(a, b, thickness, wrap, w, h)) continue;

            const mid = pointMidpoint(a.path[0]!, b.path[0]!, wrap, w, h);
            for (const victim of headOnVictims(a, b, state.gameplaySettings.headOnMode)) {
                headOnKill.set(victim.slotIndex, mid);
            }
        }
    }

    for (const [slot, point] of headOnKill) {
        const snake = state.snakes[slot];
        if (snake) killSnake(state, snake, 'snake', point);
    }
}

function resolveBodyCollisions(state: SnakeState): void {
    const thickness = state.gameplaySettings.snakeThickness;
    const wrap = state.gameplaySettings.wrapBoard;
    const w = state.gameplaySettings.arenaWidth;
    const h = state.gameplaySettings.arenaHeight;

    for (const snake of livingSnakes(state)) {
        for (const other of Object.values(state.snakes)) {
            if (!other.alive) continue;
            if (headHitsBody(snake, other, thickness, wrap, w, h)) {
                const cause: DeathCause =
                    other.slotIndex === snake.slotIndex ? 'self' : 'snake';
                killSnake(state, snake, cause);
                break;
            }
        }
    }
}

/** Resolve deaths for all living snakes after movement. */
export function resolveCollisions(state: SnakeState): void {
    for (const snake of livingSnakes(state)) {
        applyWallOrWrap(state, snake);
    }
    resolveHeadOnKills(state, livingSnakes(state));
    resolveBodyCollisions(state);
}
