import type { GameEvent } from '$lib/game/types';
import { getEventTimestamp, sortEventLogByTime } from '../eventLogTime';
import { activeEventFromLogEntry } from './activeEventFromLogEntry';
import { isEventFromThisGame } from './isEventFromThisGame';
import type { BlackSwanResultMutable, BlackSwanStateRef } from './types';

const SINGULARITY_EVENT_IDS = new Set<string>(['singularity_near', 'singularity']);

function isSingularityWorldEvent(event: GameEvent): boolean {
    if (event.type !== 'world_event') return false;
    const data = event.data as { eventId?: string } | undefined;
    if (!data?.eventId) return false;
    return SINGULARITY_EVENT_IDS.has(data.eventId);
}

export function appendSingularityFallbackFromLog(
    eventLog: GameEvent[],
    gameStartDate: Date | null,
    state: BlackSwanStateRef,
    result: BlackSwanResultMutable
): void {
    if (eventLog.length === 0) return;

    const worldEvents = eventLog.filter(isSingularityWorldEvent);
    const sortedEvents = sortEventLogByTime(worldEvents);

    for (const logEntry of sortedEvents) {
        const data = logEntry.data as { eventId: string };
        const eventId = data.eventId;
        if (state.seenBlackSwanDialogEventIds.has(eventId)) continue;

        const timestamp = getEventTimestamp(logEntry);
        if (!isEventFromThisGame(timestamp, gameStartDate)) continue;

        state.seenBlackSwanDialogEventIds.add(eventId);
        result.blackSwanEvents.push(activeEventFromLogEntry(logEntry, eventId));
    }
}
