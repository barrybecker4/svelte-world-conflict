/**
 * Shared utilities for appending events to the game event log
 */

import type { GameState, GameEvent } from '$lib/game/types';
import { MAX_EVENT_LOG_SIZE } from '$lib/game/constants/gameConstants';

/**
 * Append an event to the event log and trim to max size
 */
export function appendEvent(state: GameState, event: GameEvent): void {
    if (MAX_EVENT_LOG_SIZE < 1) {
        throw new Error('MAX_EVENT_LOG_SIZE must be >= 1');
    }
    state.eventLog.push(event);
    if (state.eventLog.length > MAX_EVENT_LOG_SIZE) {
        state.eventLog = state.eventLog.slice(-MAX_EVENT_LOG_SIZE);
    }
}

/** Keep first occurrence per `id` (merge-safe; fixes duplicate rows in broadcast tails). */
export function dedupeEventLogById(events: GameEvent[]): GameEvent[] {
    const seen = new Set<string>();
    const out: GameEvent[] = [];
    for (const e of events) {
        if (seen.has(e.id)) continue;
        seen.add(e.id);
        out.push(e);
    }
    return out;
}
