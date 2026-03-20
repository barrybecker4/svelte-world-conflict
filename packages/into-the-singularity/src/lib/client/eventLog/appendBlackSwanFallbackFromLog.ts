import type { ActiveEvent, GameEvent } from '$lib/game/types';
import { isWorldEventDialogId } from '../constants/worldEventDialogIds';
import { getEventTimestamp, sortEventLogByTime } from '../eventLogTime';
import { activeEventFromLogEntry } from './activeEventFromLogEntry';
import { isEventFromThisGame } from './isEventFromThisGame';
import type { BlackSwanResultMutable, BlackSwanStateRef } from './types';

function isBlackSwanEventWithId(event: GameEvent): boolean {
    if (event.type !== 'black_swan') return false;
    const data = event.data as { eventId?: string } | undefined;
    return data?.eventId != null;
}

export function appendBlackSwanFallbackFromLog(
    eventLog: GameEvent[],
    gameStartDate: Date | null,
    activeEvents: ActiveEvent[],
    state: BlackSwanStateRef,
    result: BlackSwanResultMutable
): void {
    if (eventLog.length === 0) return;

    const blackSwanEvents = eventLog.filter(isBlackSwanEventWithId);
    const sortedEvents = sortEventLogByTime(blackSwanEvents);
    const activeEventIds = new Set(activeEvents.map((event) => event.id));

    for (const logEntry of sortedEvents) {
        const data = logEntry.data as { eventId: string };
        const eventId = data.eventId;

        if (isWorldEventDialogId(eventId)) continue;
        if (state.seenBlackSwanDialogEventIds.has(eventId)) continue;
        if (activeEventIds.has(eventId)) continue;

        const timestamp = getEventTimestamp(logEntry);
        if (!isEventFromThisGame(timestamp, gameStartDate)) continue;

        state.seenBlackSwanDialogEventIds.add(eventId);
        result.blackSwanEvents.push(activeEventFromLogEntry(logEntry, eventId));
    }
}
