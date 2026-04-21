import { v4 as uuidv4 } from 'uuid';
import type { ActiveEvent, BlackSwanEvent, EventEffect, GameEventType, GameState } from '../../types';
import { BLACK_SWAN_EVENTS, getBlockerEventIds } from '../eventCatalog';
import { MAX_OCCURRED_EVENT_IDS, BLACK_SWAN_GRACE_PERIOD_DAYS } from '../../constants/gameConstants';
import { calculateEndDate, daysBetween, resolveYearsRandomDuration } from '../../utils/dateUtils';
import { MULTI_YEAR_GRADUAL_EVENT_IDS } from './multiYearGradualBlackSwan';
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

function buildActiveEvent(
    event: BlackSwanEvent,
    currentDate: Date,
    appliedEffects: EventEffect[],
    random01: () => number
): ActiveEvent {
    const { concrete, yearsPicked } = resolveYearsRandomDuration(event.duration, random01);
    const endDate = calculateEndDate(currentDate, concrete);
    const base: ActiveEvent = {
        id: event.id,
        name: event.name,
        description: event.description,
        startDate: new Date(currentDate),
        endDate,
        severity: event.severity,
        appliedEffects,
        isGood: event.isGood ?? false
    };
    if (MULTI_YEAR_GRADUAL_EVENT_IDS.has(event.id) && yearsPicked != null) {
        base.rampLinearEaseIn = true;
        base.resolvedDurationYears = yearsPicked;
        base.gradualSliceQuartersTotal = yearsPicked * 4;
        base.gradualSliceQuartersApplied = 0;
    }
    return base;
}

export function activateEvent(
    state: GameState,
    event: BlackSwanEvent,
    appliedEffects?: EventEffect[],
    random01?: () => number
): ActiveEvent {
    const effects = appliedEffects ?? [...event.primaryEffects];
    const rng = random01 ?? Math.random;
    const activeEvent = buildActiveEvent(event, state.currentDate, effects, rng);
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
