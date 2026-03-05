import type { GameEvent } from '$lib/game/types';

export function getEventTimestamp(entry: GameEvent): Date {
    return entry.timestamp instanceof Date
        ? entry.timestamp
        : new Date(entry.timestamp as string);
}

export function sortEventLogByTime(events: GameEvent[]): GameEvent[] {
    const copy = [...events];
    copy.sort((a, b) => {
        const timeA = getEventTimestamp(a).getTime();
        const timeB = getEventTimestamp(b).getTime();
        return timeA - timeB;
    });
    return copy;
}
