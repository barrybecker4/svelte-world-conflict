import type { GameEvent } from '#lib/game/types.js';
import { SINGULARITY_LOG_EVENT_ID_SET } from '#lib/game/events/definitions/singularityLogEventIds.js';
import { sortEventLogByTime } from '../eventLogTime';
import { appendSortedLogEntriesAsDialogs } from './appendSortedLogEntriesAsDialogs';
import type { BlackSwanResultMutable, BlackSwanStateRef } from './types';

function isSingularityWorldEvent(event: GameEvent): boolean {
    if (event.type !== 'world_event') return false;
    const data = event.data as { eventId?: string } | undefined;
    if (!data?.eventId) return false;
    return SINGULARITY_LOG_EVENT_ID_SET.has(data.eventId);
}

function getWorldEventId(entry: GameEvent): string {
    return (entry.data as { eventId: string }).eventId;
}

export function appendSingularityFallbackFromLog(
    eventLog: GameEvent[],
    gameStartDate: Date | null,
    state: BlackSwanStateRef,
    result: BlackSwanResultMutable
): void {
    if (eventLog.length === 0) return;
    const sortedEvents = sortEventLogByTime(eventLog.filter(isSingularityWorldEvent));
    appendSortedLogEntriesAsDialogs(sortedEvents, gameStartDate, state, result, {
        getEventId: getWorldEventId
    });
}
