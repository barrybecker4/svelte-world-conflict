import type { GameEvent } from '#lib/game/types.js';
import { isWorldEventDialogId } from '../constants/worldEventDialogIds';
import { getEventTimestamp } from '../eventLogTime';
import { activeEventFromLogEntry } from './activeEventFromLogEntry';
import { isEventFromThisGame } from './isEventFromThisGame';
import type { BlackSwanResultMutable, BlackSwanStateRef } from './types';

export function appendSortedLogEntriesAsDialogs(
    sortedEntries: GameEvent[],
    gameStartDate: Date | null,
    state: BlackSwanStateRef,
    result: BlackSwanResultMutable,
    options: {
        getEventId: (entry: GameEvent) => string;
        activeEventIds?: Set<string>;
        skipWorldEventDialogIds?: boolean;
    }
): void {
    const { getEventId, activeEventIds, skipWorldEventDialogIds } = options;
    for (const logEntry of sortedEntries) {
        const eventId = getEventId(logEntry);
        if (skipWorldEventDialogIds && isWorldEventDialogId(eventId)) continue;
        if (state.seenBlackSwanDialogEventIds.has(eventId)) continue;
        if (activeEventIds?.has(eventId)) continue;
        const timestamp = getEventTimestamp(logEntry);
        if (!isEventFromThisGame(timestamp, gameStartDate)) continue;
        state.seenBlackSwanDialogEventIds.add(eventId);
        result.blackSwanEvents.push(activeEventFromLogEntry(logEntry, eventId));
    }
}
