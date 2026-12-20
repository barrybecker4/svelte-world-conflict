import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { SnakeState } from '#lib/game/entities/gameTypes.js';

/** Record that an elimination or food eat happened this tick. */
export function noteRoundProgress(state: SnakeState): void {
    state.lastProgressTick = state.tick;
}

/** Ticks since last elimination or food growth (0 at round start). */
export function ticksSinceProgress(state: SnakeState): number {
    return Math.max(0, state.tick - state.lastProgressTick);
}

export function stalemateLimitTicks(): number {
    return SNAKE_CONSTANTS.STALEMATE_NO_PROGRESS_SECONDS * SNAKE_CONSTANTS.TICK_RATE_HZ;
}

/**
 * 0 = calm; 1 = fully hungry. Ramps from 25% → 75% of the stalemate window so AI
 * seeks food / takes risks before the hard round timeout fires.
 */
export function stalemateHungerScale(state: SnakeState): number {
    const limit = stalemateLimitTicks();
    const elapsed = ticksSinceProgress(state);
    const start = limit * 0.25;
    const full = limit * 0.75;
    if (elapsed <= start) return 0;
    if (elapsed >= full) return 1;
    return (elapsed - start) / (full - start);
}
