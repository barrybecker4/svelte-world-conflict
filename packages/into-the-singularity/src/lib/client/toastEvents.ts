import type { GameEvent } from '$lib/game/types';
import { isEventFromThisGame } from './blackSwanFromEventLog';
import { getEventTimestamp, sortEventLogByTime } from './eventLogTime';

const WORLD_EVENT_DIALOG_IDS = ['bitcoin_standard_approaching', 'bitcoin_standard'] as const;
const WORLD_EVENT_DIALOG_IDS_SET = new Set<string>(WORLD_EVENT_DIALOG_IDS);

function shouldToastEvent(e: GameEvent): boolean {
    if (e.type === 'tech_unlock' || e.type === 'macro_change') return true;
    if (e.type !== 'world_event') return false;
    const eventId = (e.data as { eventId?: string } | undefined)?.eventId;
    if (eventId == null) return true;
    return !WORLD_EVENT_DIALOG_IDS_SET.has(eventId);
}

/**
 * Returns event log entries that should trigger a toast (world_event excluding dialog ids,
 * tech_unlock, macro_change), from this game and not yet seen. Sorted by timestamp.
 */
export function getEventsToToast(
    eventLog: GameEvent[],
    gameStartDate: Date | null,
    seenToastEventIds: Set<string>
): GameEvent[] {
    const filtered = eventLog.filter(
        (e) =>
            shouldToastEvent(e) &&
            !seenToastEventIds.has(e.id) &&
            isEventFromThisGame(getEventTimestamp(e), gameStartDate)
    );
    return sortEventLogByTime(filtered);
}

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

const EVENT_TYPE_TO_VARIANT: Record<'world_event' | 'tech_unlock' | 'macro_change', ToastVariant> = {
    tech_unlock: 'success',
    world_event: 'info',
    macro_change: 'info'
};

export function getToastVariantForEventType(
    type: 'world_event' | 'tech_unlock' | 'macro_change'
): ToastVariant {
    return EVENT_TYPE_TO_VARIANT[type];
}
