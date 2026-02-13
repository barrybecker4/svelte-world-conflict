/**
 * Shared utilities for appending events to the game event log
 */

import type { GameState, GameEvent } from '$lib/game/types';
import { MAX_EVENT_LOG_SIZE } from '$lib/game/constants/gameConstants';

/**
 * Append an event to the event log and trim to max size
 */
export function appendEvent(state: GameState, event: GameEvent): void {
    state.eventLog.push(event);
    if (state.eventLog.length > MAX_EVENT_LOG_SIZE) {
        state.eventLog = state.eventLog.slice(-MAX_EVENT_LOG_SIZE);
    }
}
