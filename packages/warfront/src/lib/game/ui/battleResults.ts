import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { Player, WarfrontState } from '$lib/game/entities/gameTypes';

/** Winner first, then by units killed descending. */
export function compareResultsPlayers(a: Player, b: Player, winnerId: number | undefined): number {
    if (winnerId !== undefined) {
        if (a.slotIndex === winnerId) return -1;
        if (b.slotIndex === winnerId) return 1;
    }
    return b.unitsKilled - a.unitsKilled;
}

export function sortedResultsPlayers(state: WarfrontState): Player[] {
    return [...state.players].sort((a, b) => compareResultsPlayers(a, b, state.winnerId));
}

/** Format match clock from tick count (includes brief countdown). */
export function formatMatchDuration(tick: number): string {
    const totalSec = Math.max(0, Math.floor(tick / WARFRONT_CONSTANTS.TICK_RATE_HZ));
    const hours = Math.floor(totalSec / 3600);
    const minutes = Math.floor((totalSec % 3600) / 60);
    const seconds = totalSec % 60;
    if (hours > 0) {
        return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** Result overlay title for the local player (or spectator). */
export function resultHeadline(localSlotIndex: number | null, localWon: boolean): string {
    if (localSlotIndex === null) return 'Battle over';
    return localWon ? 'Victory' : 'Defeat';
}
