import type { WarfrontState } from '#lib/game/entities/gameTypes.js';

/**
 * True when the room can skip simulation ticks to save DO CPU.
 * An RTS economy always progresses, so games only go quiescent when finished.
 */
export function isWarfrontQuiescent(state: WarfrontState): boolean {
    return state.phase === 'finished';
}
