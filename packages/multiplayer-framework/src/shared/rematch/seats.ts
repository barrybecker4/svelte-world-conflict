import type { RematchGameRecordLike, RematchPlayerLike } from './types';
import type { RematchGameWithPending } from './openSeats';
import { pendingHasOpenSlots } from './openSeats';

export function isSeatedPlayer(game: RematchGameRecordLike, slotIndex: number): boolean {
    const player = game.players.find(p => p.slotIndex === slotIndex);
    return !!player?.name.trim();
}

function isNamedHuman(player: RematchPlayerLike): boolean {
    return !!player.name.trim() && !player.isAI;
}

/** Named human seats only — AI must not block rematch arrival auto-start. */
export function namedHumanSeatIndexes(game: RematchGameRecordLike): number[] {
    return game.players.filter(isNamedHuman).map(p => p.slotIndex);
}

export function countNamedHumans(game: RematchGameRecordLike): number {
    return namedHumanSeatIndexes(game).length;
}

/**
 * Solo or human+AI rematches may auto-start; 2+ humans wait for arrivals.
 * Arena rematches with Open seats (absent peers) stay PENDING for the lobby.
 */
export function shouldAutoStartRematch(game: RematchGameWithPending): boolean {
    if (pendingHasOpenSlots(game)) {
        return false;
    }
    return countNamedHumans(game) <= 1;
}
