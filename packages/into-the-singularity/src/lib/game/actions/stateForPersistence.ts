import type { GameState } from '#lib/game/types.js';

/**
 * Strip wire-only ephemeral fields before KV/DO persistence.
 *
 * Currently Singularity has no fields that are purely wire-only — `actionSeq`
 * and `simulationAccumulatedDays` are intentionally persisted. This function
 * is a hook for future ephemeral fields (Phase 5 simulation kernel may add
 * transient per-tick buffers).
 */
export function stateForPersistence(state: GameState): GameState {
    return state;
}
