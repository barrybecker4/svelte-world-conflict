import type { GameEvent } from '#lib/game/types.js';
import { BITCOIN_EVENTS } from '#lib/game/events/definitions/bitcoinEvents.js';
import { WORLD_EVENT_DIALOG_IDS } from '../constants/worldEventDialogIds';
import { getEventTimestamp } from '../eventLogTime';
import { isEventFromThisGame } from './isEventFromThisGame';
import { resolveWorldEventDescription } from './worldEventDescription';
import type { BlackSwanResultMutable, BlackSwanStateRef, MacroForWorldEvent } from './types';

function findUnseenWorldEventById(
    eventLog: GameEvent[],
    seenWorldEventDialogIds: Set<string>,
    worldEventId: string
): GameEvent | null {
    const event = eventLog.find(entry => {
        if (entry.type !== 'world_event') return false;
        const data = entry.data as { eventId?: string } | undefined;
        if (data?.eventId !== worldEventId) return false;
        if (seenWorldEventDialogIds.has(entry.id)) return false;
        return true;
    });
    return event ?? null;
}

export function appendWorldEventDialogsFromLog(
    eventLog: GameEvent[],
    gameStartDate: Date | null,
    macro: MacroForWorldEvent,
    state: BlackSwanStateRef,
    result: BlackSwanResultMutable
): void {
    if (eventLog.length === 0) return;

    for (const worldEventId of WORLD_EVENT_DIALOG_IDS) {
        if (worldEventId === 'bitcoin_standard' && macro.monetaryStandard !== 'bitcoin') continue;

        const logEntry = findUnseenWorldEventById(eventLog, state.seenWorldEventDialogIds, worldEventId);
        if (!logEntry) continue;

        const timestamp = getEventTimestamp(logEntry);
        if (!isEventFromThisGame(timestamp, gameStartDate)) continue;

        const catalogEvent = BITCOIN_EVENTS.find(event => event.id === worldEventId);
        if (!catalogEvent) continue;

        result.blackSwanEvents.push({
            id: catalogEvent.id,
            name: catalogEvent.name,
            description: resolveWorldEventDescription(worldEventId, logEntry, macro, catalogEvent.description),
            startDate: timestamp,
            endDate: null,
            severity: catalogEvent.severity,
            appliedEffects: catalogEvent.primaryEffects ?? [],
            isGood: catalogEvent.isGood ?? false
        });
        state.seenWorldEventDialogIds.add(logEntry.id);
    }
}
