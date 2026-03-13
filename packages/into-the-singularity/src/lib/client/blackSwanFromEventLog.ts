import type { ActiveEvent, GameEvent } from '$lib/game/types';
import { BITCOIN_EVENTS } from '$lib/game/events/definitions/bitcoinEvents';
import { BLACK_SWAN_EVENTS } from '$lib/game/events/eventCatalog';
import { getEventTimestamp, sortEventLogByTime } from './eventLogTime';

export interface BlackSwanStateRef {
    seenWorldEventDialogIds: Set<string>;
    seenBlackSwanDialogEventIds: Set<string>;
}

export interface BlackSwanResultMutable {
    blackSwanEvents: ActiveEvent[];
}

const WORLD_EVENT_DIALOG_IDS = ['bitcoin_standard_approaching', 'bitcoin_standard'] as const;
const WORLD_EVENT_DIALOG_IDS_SET = new Set<string>(WORLD_EVENT_DIALOG_IDS);
const SINGULARITY_EVENT_IDS = ['singularity_near', 'singularity'] as const;
const SINGULARITY_EVENT_IDS_SET = new Set<string>(SINGULARITY_EVENT_IDS);
const TRANSITION_DATE_PLACEHOLDER = '{TRANSITION_DATE}';

export function isEventFromThisGame(
    timestamp: Date,
    gameStartDate: Date | null
): boolean {
    if (!gameStartDate) return true;
    if (isNaN(gameStartDate.getTime())) return true;
    return timestamp >= gameStartDate;
}

export function activeEventFromLogEntry(
    logEntry: GameEvent,
    eventId: string
): ActiveEvent {
    const startDate = getEventTimestamp(logEntry);
    const name = typeof logEntry.title === 'string' ? logEntry.title : 'Event';
    const description = typeof logEntry.description === 'string' ? logEntry.description : '';
    const severity = typeof logEntry.severity === 'number' ? logEntry.severity : 2;
    const isGood = logEntry.isGood === true;
    const catalogEvent = BLACK_SWAN_EVENTS.find((e) => e.id === eventId);
    return {
        id: eventId,
        name,
        description,
        startDate,
        endDate: null,
        severity,
        appliedEffects: catalogEvent?.primaryEffects ?? [],
        isGood
    };
}

function formatTransitionDate(triggerDate: Date): string {
    return triggerDate.toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric'
    });
}

interface MacroForWorldEvent {
    monetaryStandard?: string;
    pendingCascades?: { eventId: string; triggerDate: Date }[];
}

export function resolveWorldEventDescription(
    eventId: string,
    logEntry: GameEvent,
    macro: MacroForWorldEvent
): string {
    if (eventId !== 'bitcoin_standard_approaching') {
        const catalogEvent = BITCOIN_EVENTS.find(e => e.id === eventId);
        return catalogEvent?.description ?? '';
    }
    const logDesc = typeof logEntry.description === 'string' ? logEntry.description : '';
    if (logDesc && !logDesc.includes(TRANSITION_DATE_PLACEHOLDER)) {
        return logDesc;
    }
    const catalogEvent = BITCOIN_EVENTS.find(e => e.id === eventId);
    const description = catalogEvent?.description ?? '';
    if (!description.includes(TRANSITION_DATE_PLACEHOLDER)) {
        return description;
    }
    const btcCascade = macro.pendingCascades?.find((c) => c.eventId === 'bitcoin_standard');
    const triggerDate =
        btcCascade?.triggerDate != null
            ? btcCascade.triggerDate instanceof Date
                ? btcCascade.triggerDate
                : new Date(btcCascade.triggerDate as string)
            : null;
    const formatted =
        triggerDate != null && !isNaN(triggerDate.getTime())
            ? formatTransitionDate(triggerDate)
            : null;
    if (formatted) {
        return description.replace(TRANSITION_DATE_PLACEHOLDER, formatted);
    }
    return description.replace(` on ${TRANSITION_DATE_PLACEHOLDER}`, '.');
}

function findUnseenWorldEventByEventId(
    eventLog: GameEvent[],
    seenWorldEventDialogIds: Set<string>,
    eventId: string
): GameEvent | null {
    const found = eventLog.find(
        (e: GameEvent) =>
            e.type === 'world_event' &&
            (e.data as { eventId?: string } | undefined)?.eventId === eventId &&
            !seenWorldEventDialogIds.has(e.id)
    );
    return found ?? null;
}

export function appendWorldEventDialogsFromLog(
    eventLog: GameEvent[],
    gameStartDate: Date | null,
    macro: MacroForWorldEvent,
    state: BlackSwanStateRef,
    result: BlackSwanResultMutable
): void {
    if (eventLog.length === 0) return;
    for (const eventId of WORLD_EVENT_DIALOG_IDS) {
        if (eventId === 'bitcoin_standard' && macro.monetaryStandard !== 'bitcoin') {
            continue;
        }
        const logEntry = findUnseenWorldEventByEventId(
            eventLog,
            state.seenWorldEventDialogIds,
            eventId
        );
        if (!logEntry) continue;
        const timestamp = getEventTimestamp(logEntry);
        if (!isEventFromThisGame(timestamp, gameStartDate)) continue;
        const catalogEvent = BITCOIN_EVENTS.find(e => e.id === eventId);
        if (!catalogEvent) continue;
        const description = resolveWorldEventDescription(eventId, logEntry, macro);
        result.blackSwanEvents.push({
            id: catalogEvent.id,
            name: catalogEvent.name,
            description,
            startDate: timestamp,
            endDate: null,
            severity: catalogEvent.severity,
            appliedEffects: catalogEvent.primaryEffects ?? [],
            isGood: catalogEvent.isGood ?? false
        });
        state.seenWorldEventDialogIds.add(logEntry.id);
    }
}

export function appendBlackSwanFallbackFromLog(
    eventLog: GameEvent[],
    gameStartDate: Date | null,
    activeEvents: ActiveEvent[],
    state: BlackSwanStateRef,
    result: BlackSwanResultMutable
): void {
    if (eventLog.length === 0) return;
    const filtered = eventLog.filter(
        (e: GameEvent) =>
            e.type === 'black_swan' &&
            (e.data as { eventId?: string } | undefined)?.eventId != null
    );
    const sorted = sortEventLogByTime(filtered);
    const activeEventIds = new Set(activeEvents.map((e) => e.id));
    for (const logEntry of sorted) {
        const eventId = (logEntry.data as { eventId: string }).eventId;
        if (WORLD_EVENT_DIALOG_IDS_SET.has(eventId)) continue;
        if (state.seenBlackSwanDialogEventIds.has(eventId)) continue;
        if (activeEventIds.has(eventId)) continue;
        const timestamp = getEventTimestamp(logEntry);
        if (!isEventFromThisGame(timestamp, gameStartDate)) continue;
        state.seenBlackSwanDialogEventIds.add(eventId);
        result.blackSwanEvents.push(activeEventFromLogEntry(logEntry, eventId));
    }
}

export function appendSingularityFallbackFromLog(
    eventLog: GameEvent[],
    gameStartDate: Date | null,
    state: BlackSwanStateRef,
    result: BlackSwanResultMutable
): void {
    if (eventLog.length === 0) return;
    const filtered = eventLog.filter(
        (e: GameEvent) =>
            e.type === 'world_event' &&
            SINGULARITY_EVENT_IDS_SET.has(
                (e.data as { eventId?: string } | undefined)?.eventId ?? ''
            )
    );
    const sorted = sortEventLogByTime(filtered);
    for (const logEntry of sorted) {
        const eventId = (logEntry.data as { eventId: string }).eventId;
        if (state.seenBlackSwanDialogEventIds.has(eventId)) continue;
        const timestamp = getEventTimestamp(logEntry);
        if (!isEventFromThisGame(timestamp, gameStartDate)) continue;
        state.seenBlackSwanDialogEventIds.add(eventId);
        result.blackSwanEvents.push(activeEventFromLogEntry(logEntry, eventId));
    }
}
