import type { ActiveEvent, GameEvent } from '#lib/game/types.js';
import { sortEventLogByTime } from '../eventLogTime';
import { appendSortedLogEntriesAsDialogs } from './appendSortedLogEntriesAsDialogs';
import type { BlackSwanResultMutable, BlackSwanStateRef } from './types';

function isBlackSwanEventWithId(event: GameEvent): boolean {
    if (event.type !== 'black_swan') return false;
    const data = event.data as { eventId?: string } | undefined;
    return data?.eventId != null;
}

function getBlackSwanEventId(entry: GameEvent): string {
    return (entry.data as { eventId: string }).eventId;
}

export function appendBlackSwanFallbackFromLog(
    eventLog: GameEvent[],
    gameStartDate: Date | null,
    activeEvents: ActiveEvent[],
    state: BlackSwanStateRef,
    result: BlackSwanResultMutable
): void {
    if (eventLog.length === 0) return;
    const sortedEvents = sortEventLogByTime(eventLog.filter(isBlackSwanEventWithId));
    const activeEventIds = new Set(activeEvents.map(event => event.id));
    appendSortedLogEntriesAsDialogs(sortedEvents, gameStartDate, state, result, {
        getEventId: getBlackSwanEventId,
        activeEventIds,
        skipWorldEventDialogIds: true
    });
}
