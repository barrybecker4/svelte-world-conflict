import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { SnakeEntity, SnakeState } from '$lib/game/entities/gameTypes';
import { distanceToPolylineSkippingNeck, wrapPoint } from './geometry';

function killSnake(state: SnakeState, snake: SnakeEntity): void {
    if (!snake.alive) return;
    snake.alive = false;
    snake.fadeTicksRemaining = SNAKE_CONSTANTS.FADE_SECONDS * SNAKE_CONSTANTS.TICK_RATE_HZ;
    if (!state.eliminated.includes(snake.slotIndex)) {
        state.eliminated.push(snake.slotIndex);
    }
}

export function applyWallOrWrap(state: SnakeState, snake: SnakeEntity): void {
    const head = snake.path[0];
    if (!head) return;
    const r = state.gameplaySettings.snakeThickness / 2;
    const { arenaWidth: w, arenaHeight: h, wrapBoard } = state.gameplaySettings;

    if (wrapBoard) {
        const wrapped = wrapPoint(head, w, h);
        head.x = wrapped.x;
        head.y = wrapped.y;
        return;
    }

    if (head.x - r < 0 || head.x + r > w || head.y - r < 0 || head.y + r > h) {
        killSnake(state, snake);
    }
}

function headsCollide(a: SnakeEntity, b: SnakeEntity, thickness: number): boolean {
    const ha = a.path[0];
    const hb = b.path[0];
    if (!ha || !hb) return false;
    return Math.hypot(ha.x - hb.x, ha.y - hb.y) < thickness;
}

function headHitsBody(headSnake: SnakeEntity, bodySnake: SnakeEntity, thickness: number): boolean {
    const head = headSnake.path[0];
    if (!head || bodySnake.path.length < 2) return false;

    // Own neck grace; other snakes skip their head (handled by head-on rules).
    const skip =
        headSnake.slotIndex === bodySnake.slotIndex
            ? SNAKE_CONSTANTS.NECK_GRACE_WIDTHS * thickness
            : thickness;

    const d = distanceToPolylineSkippingNeck(head, bodySnake.path, skip);
    return d < thickness;
}

/** Resolve deaths for all living snakes after movement. */
export function resolveCollisions(state: SnakeState): void {
    const thickness = state.gameplaySettings.snakeThickness;
    const living = Object.values(state.snakes).filter(s => s.alive);

    for (const snake of living) {
        applyWallOrWrap(state, snake);
    }

    const stillAlive = () => Object.values(state.snakes).filter(s => s.alive);

    // Head-on first (so body checks can ignore the other head)
    const aliveForHeads = stillAlive();
    const headOnKill = new Set<number>();

    for (let i = 0; i < aliveForHeads.length; i++) {
        for (let j = i + 1; j < aliveForHeads.length; j++) {
            const a = aliveForHeads[i]!;
            const b = aliveForHeads[j]!;
            if (!headsCollide(a, b, thickness)) continue;

            if (state.gameplaySettings.headOnMode === 'mutual') {
                headOnKill.add(a.slotIndex);
                headOnKill.add(b.slotIndex);
            } else if (a.length > b.length) {
                headOnKill.add(b.slotIndex);
            } else if (b.length > a.length) {
                headOnKill.add(a.slotIndex);
            } else {
                headOnKill.add(a.slotIndex);
                headOnKill.add(b.slotIndex);
            }
        }
    }

    for (const slot of headOnKill) {
        const snake = state.snakes[slot];
        if (snake) killSnake(state, snake);
    }

    // Body collisions (including self beyond neck)
    for (const snake of stillAlive()) {
        for (const other of Object.values(state.snakes)) {
            if (!other.alive) continue;
            if (headHitsBody(snake, other, thickness)) {
                killSnake(state, snake);
                break;
            }
        }
    }
}

export { killSnake };
