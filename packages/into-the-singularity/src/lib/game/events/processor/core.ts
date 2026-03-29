import { v4 as uuidv4 } from 'uuid';
import type { ActiveEvent, BlackSwanEvent, EventEffect, GameEventType, GameState } from '../../types';
import { BLACK_SWAN_EVENTS, getBlockerEventIds } from '../eventCatalog';
import { MAX_OCCURRED_EVENT_IDS, BLACK_SWAN_GRACE_PERIOD_DAYS } from '../../constants/gameConstants';
import { calculateEndDate, daysBetween } from '../../utils/dateUtils';
import { appendEvent } from '../../utils/eventLogUtils';

export function findBlackSwanEvent(eventId: string): BlackSwanEvent | undefined {
    return BLACK_SWAN_EVENTS.find(event => event.id === eventId);
}

export function isPastGracePeriod(state: GameState): boolean {
    const daysSinceStart = daysBetween(state.config.startDate, state.currentDate);
    return daysSinceStart >= BLACK_SWAN_GRACE_PERIOD_DAYS;
}

export function isEventActive(state: GameState, eventId: string): boolean {
    return state.macro.activeEvents.some(event => event.id === eventId);
}

export function hasOccurredEvent(state: GameState, eventId: string): boolean {
    return (state.macro.occurredEventIds ?? []).includes(eventId);
}

export function ensureOccurredEventIds(state: GameState): string[] {
    if (state.macro.occurredEventIds == null) {
        state.macro.occurredEventIds = [];
    }
    return state.macro.occurredEventIds;
}

export function pruneOccurredEventIds(occurredEventIds: string[]): void {
    if (occurredEventIds.length <= MAX_OCCURRED_EVENT_IDS) return;
    const blockers = getBlockerEventIds();
    const blockerIds = occurredEventIds.filter(id => blockers.has(id));
    const recentIds = occurredEventIds.slice(-MAX_OCCURRED_EVENT_IDS);
    const mergedIds = [...new Set([...blockerIds, ...recentIds])];
    occurredEventIds.length = 0;
    occurredEventIds.push(...mergedIds);
}

export function recordOccurredEvent(state: GameState, eventId: string): void {
    const occurredEventIds = ensureOccurredEventIds(state);
    occurredEventIds.push(eventId);
    pruneOccurredEventIds(occurredEventIds);
}

function buildActiveEvent(event: BlackSwanEvent, currentDate: Date, appliedEffects: EventEffect[]): ActiveEvent {
    return {
        id: event.id,
        name: event.name,
        description: event.description,
        startDate: new Date(currentDate),
        endDate: calculateEndDate(currentDate, event.duration),
        severity: event.severity,
        appliedEffects,
        isGood: event.isGood ?? false
    };
}

export function activateEvent(
    state: GameState,
    event: BlackSwanEvent,
    appliedEffects: EventEffect[] = [...event.primaryEffects]
): ActiveEvent {
    const activeEvent = buildActiveEvent(event, state.currentDate, appliedEffects);
    state.macro.activeEvents.push(activeEvent);
    recordOccurredEvent(state, event.id);
    return activeEvent;
}

export function appendTriggeredEventToLog(
    state: GameState,
    event: BlackSwanEvent,
    type: GameEventType,
    description = event.description
): void {
    if (!event.repeatable) {
        const dup = state.eventLog.some(e => {
            const d = e.data as { eventId?: string } | undefined;
            return (e.type === 'world_event' || e.type === 'black_swan') && d?.eventId === event.id;
        });
        if (dup) return;
    }

    appendEvent(state, {
        id: uuidv4(),
        type,
        timestamp: new Date(state.currentDate),
        title: event.name,
        description,
        severity: event.severity,
        isGood: event.isGood ?? false,
        data: { eventId: event.id }
    });
}
