import type { SnakeState } from '#lib/game/entities/gameTypes.js';

/** True when no further ticks are needed (match over). */
export function isSnakeQuiescent(state: SnakeState): boolean {
    return state.phase === 'finished';
}
