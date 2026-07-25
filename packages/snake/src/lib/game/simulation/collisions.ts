import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { DeathCause, Point, SnakeEntity, SnakeState } from '$lib/game/entities/gameTypes';
import {
    createPathBreak,
    distanceToPolylineSkippingNeck,
    isPathBreak,
    toroidalDistance,
    wrapPoint
} from './geometry';

function impactPoint(snake: SnakeEntity, override?: Point): Point {
    if (override) return { x: override.x, y: override.y };
    const head = snake.path[0];
    return head ? { x: head.x, y: head.y } : { x: 0, y: 0 };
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
            // Break the polyline so length/collision/draw do not span the arena.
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
    if (wrap) return toroidalDistance(ha, hb, w, h) < thickness;
    return Math.hypot(ha.x - hb.x, ha.y - hb.y) < thickness;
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

    // Own neck grace; other snakes skip their head (handled by head-on rules).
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

/** Resolve deaths for all living snakes after movement. */
export function resolveCollisions(state: SnakeState): void {
    const thickness = state.gameplaySettings.snakeThickness;
    const wrap = state.gameplaySettings.wrapBoard;
    const w = state.gameplaySettings.arenaWidth;
    const h = state.gameplaySettings.arenaHeight;
    const living = Object.values(state.snakes).filter(s => s.alive);

    for (const snake of living) {
        applyWallOrWrap(state, snake);
    }

    const stillAlive = () => Object.values(state.snakes).filter(s => s.alive);

    // Head-on first (so body checks can ignore the other head)
    const aliveForHeads = stillAlive();
    const headOnKill = new Map<number, Point>();

    for (let i = 0; i < aliveForHeads.length; i++) {
        for (let j = i + 1; j < aliveForHeads.length; j++) {
            const a = aliveForHeads[i]!;
            const b = aliveForHeads[j]!;
            if (!headsCollide(a, b, thickness, wrap, w, h)) continue;

            const ha = a.path[0]!;
            const hb = b.path[0]!;
            const mid = { x: (ha.x + hb.x) / 2, y: (ha.y + hb.y) / 2 };

            if (state.gameplaySettings.headOnMode === 'mutual') {
                headOnKill.set(a.slotIndex, mid);
                headOnKill.set(b.slotIndex, mid);
            } else if (a.length > b.length) {
                headOnKill.set(b.slotIndex, mid);
            } else if (b.length > a.length) {
                headOnKill.set(a.slotIndex, mid);
            } else {
                headOnKill.set(a.slotIndex, mid);
                headOnKill.set(b.slotIndex, mid);
            }
        }
    }

    for (const [slot, point] of headOnKill) {
        const snake = state.snakes[slot];
        if (snake) killSnake(state, snake, 'snake', point);
    }

    // Body collisions (including self beyond neck)
    for (const snake of stillAlive()) {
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
