import type { ActiveEvent, GameEvent } from '#lib/game/types.js';
import { BLACK_SWAN_EVENTS } from '#lib/game/events/eventCatalog.js';
import { getEventTimestamp } from '../eventLogTime';

export function activeEventFromLogEntry(logEntry: GameEvent, eventId: string): ActiveEvent {
    const startDate = getEventTimestamp(logEntry);
    const name = typeof logEntry.title === 'string' ? logEntry.title : 'Event';
    const description = typeof logEntry.description === 'string' ? logEntry.description : '';
    const severity = typeof logEntry.severity === 'number' ? logEntry.severity : 2;
    const isGood = logEntry.isGood === true;
    const catalogEvent = BLACK_SWAN_EVENTS.find(event => event.id === eventId);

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
