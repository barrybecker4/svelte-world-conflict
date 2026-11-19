/**
 * Shared utilities for appending events to the game event log
 */

import type { GameState, GameEvent } from '#lib/game/types.js';
import { MAX_EVENT_LOG_SIZE } from '#lib/game/constants/gameConstants.js';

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

/**
 * Id-dedupe first, then collapse duplicate tech_unlock rows for the same milestone.
 * Needed when merge retains two rows with different ids (same logical unlock).
 */
export function dedupeEventLogByIdAndTechUnlockMilestone(events: GameEvent[]): GameEvent[] {
    const byId = dedupeEventLogById(events);
    const seenMilestones = new Set<string>();
    const out: GameEvent[] = [];
    for (const e of byId) {
        if (e.type === 'tech_unlock') {
            const m = (e.data as { milestone?: string } | undefined)?.milestone;
            if (typeof m === 'string') {
                if (seenMilestones.has(m)) continue;
                seenMilestones.add(m);
            }
        }
        out.push(e);
    }
    return out;
}
