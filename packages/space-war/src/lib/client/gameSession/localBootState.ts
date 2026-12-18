import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';

/**
 * Prefer a tab-local mid-match checkpoint over the stale KV initial state after refresh.
 */
export function pickLocalBootState(
    initial: SpaceWarState,
    checkpoint: SpaceWarState | null
): SpaceWarState {
    if (!checkpoint || checkpoint.gameId !== initial.gameId) {
        return initial;
    }

    if (
        checkpoint.tick > initial.tick ||
        (checkpoint.phase !== 'countdown' && initial.phase === 'countdown')
    ) {
        return checkpoint;
    }

    return initial;
}
