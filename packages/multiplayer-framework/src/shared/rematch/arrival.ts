import { pendingHasOpenSlots } from './openSeats';
import { isSeatedPlayer, namedHumanSeatIndexes } from './seats';
import type { RematchGameWithPending } from './openSeats';

export type MarkRematchArrivalResult = {
    /** Every named human seat has opened the rematch lobby (and no Open seats remain). */
    allArrived: boolean;
    alreadyArrived: boolean;
};

/**
 * Record that a seated player opened the rematch lobby.
 * Does not activate the game — callers decide how to start when `allArrived`.
 */
export function markRematchArrival(
    game: RematchGameWithPending,
    slotIndex: number,
    now = Date.now()
): MarkRematchArrivalResult {
    if (game.status !== 'PENDING') {
        return { allArrived: false, alreadyArrived: true };
    }
    if (!isSeatedPlayer(game, slotIndex)) {
        return { allArrived: false, alreadyArrived: false };
    }

    const arrived = new Set(game.rematchArrivedSlots ?? []);
    const alreadyArrived = arrived.has(slotIndex);
    arrived.add(slotIndex);
    game.rematchArrivedSlots = [...arrived].sort((a, b) => a - b);
    game.lastUpdateAt = now;

    const humans = namedHumanSeatIndexes(game);
    if (humans.length === 0) {
        return { allArrived: false, alreadyArrived };
    }

    const allArrived = !pendingHasOpenSlots(game) && humans.every(slot => arrived.has(slot));
    return { allArrived, alreadyArrived };
}
