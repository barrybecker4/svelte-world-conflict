import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import type { PlayerEventPayload } from '#lib/game/utils/playerEventFactory.js';

/** Cap matches the client event log (`playerEventStore` MAX_EVENTS). */
export const MAX_PLAYER_EVENT_HISTORY = 100;

/**
 * Append presentation events onto persisted game-state history.
 * Incoming batches are chronological (oldest first); history is newest-first.
 */
export function appendPlayerEventHistory(
    state: GalactopolyGameStateData,
    newEvents: PlayerEventPayload[] | undefined
): void {
    if (!newEvents?.length) return;

    const existing = state.playerEventHistory ?? [];
    const existingIds = new Set(existing.map(event => event.id));
    const toAdd = [...newEvents].reverse().filter(event => !existingIds.has(event.id));
    if (toAdd.length === 0) return;

    state.playerEventHistory = [...toAdd, ...existing].slice(0, MAX_PLAYER_EVENT_HISTORY);
}
