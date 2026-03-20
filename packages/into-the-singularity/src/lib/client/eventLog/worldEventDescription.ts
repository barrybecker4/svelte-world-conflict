import type { GameEvent } from '$lib/game/types';
import { BITCOIN_EVENTS } from '$lib/game/events/definitions/bitcoinEvents';
import type { MacroForWorldEvent } from './types';

const TRANSITION_DATE_PLACEHOLDER = '{TRANSITION_DATE}';

function formatTransitionDate(triggerDate: Date): string {
    return triggerDate.toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric'
    });
}

function getTriggerDate(macro: MacroForWorldEvent): Date | null {
    const bitcoinCascade = macro.pendingCascades?.find((cascade) => cascade.eventId === 'bitcoin_standard');
    const cascadeDate = bitcoinCascade?.triggerDate;
    if (!cascadeDate) return null;
    if (cascadeDate instanceof Date) return cascadeDate;
    const parsedDate = new Date(cascadeDate as string);
    if (isNaN(parsedDate.getTime())) return null;
    return parsedDate;
}

function getCatalogDescription(eventId: string): string {
    const catalogEvent = BITCOIN_EVENTS.find((event) => event.id === eventId);
    return catalogEvent?.description ?? '';
}

export function resolveWorldEventDescription(
    eventId: string,
    logEntry: GameEvent,
    macro: MacroForWorldEvent
): string {
    if (eventId !== 'bitcoin_standard_approaching') {
        return getCatalogDescription(eventId);
    }

    const logDescription = typeof logEntry.description === 'string' ? logEntry.description : '';
    if (logDescription && !logDescription.includes(TRANSITION_DATE_PLACEHOLDER)) {
        return logDescription;
    }

    const description = getCatalogDescription(eventId);
    if (!description.includes(TRANSITION_DATE_PLACEHOLDER)) {
        return description;
    }

    const triggerDate = getTriggerDate(macro);
    if (!triggerDate) {
        return description.replace(` on ${TRANSITION_DATE_PLACEHOLDER}`, '.');
    }

    const formattedDate = formatTransitionDate(triggerDate);
    return description.replace(TRANSITION_DATE_PLACEHOLDER, formattedDate);
}
