import type { ActiveEvent, GameState } from '../../types';

function isSameCalendarDay(left: Date, right: Date): boolean {
    return (
        left.getFullYear() === right.getFullYear() &&
        left.getMonth() === right.getMonth() &&
        left.getDate() === right.getDate()
    );
}

function shouldKeepActiveEvent(event: ActiveEvent, currentDate: Date): boolean {
    if (event.endDate === null) {
        return isSameCalendarDay(event.startDate, currentDate);
    }
    return event.endDate > currentDate;
}

function getRemovedActiveEventIds(beforeEvents: ActiveEvent[], afterEvents: ActiveEvent[]): string[] {
    const remainingIds = new Set(afterEvents.map(event => event.id));
    return beforeEvents.map(event => event.id).filter(eventId => !remainingIds.has(eventId));
}

function clearRemovedStockIndexFactors(state: GameState, removedEventIds: string[]): void {
    if (removedEventIds.length === 0) return;
    const stockIndexEventFactors = state.macro.stockIndexEventFactors;
    if (!stockIndexEventFactors) return;
    for (const eventId of removedEventIds) {
        delete stockIndexEventFactors[eventId];
    }
}

function clearRemovedTechProgressEventFactors(state: GameState, removedEventIds: string[]): void {
    if (removedEventIds.length === 0) return;
    const techProgressEventFactors = state.macro.techProgressEventFactors;
    if (!techProgressEventFactors) return;
    for (const eventId of removedEventIds) {
        delete techProgressEventFactors[eventId];
    }
}

export function cleanupExpiredEvents(state: GameState): void {
    const beforeEvents = state.macro.activeEvents;
    const afterEvents = beforeEvents.filter(event => shouldKeepActiveEvent(event, state.currentDate));
    state.macro.activeEvents = afterEvents;
    const removedEventIds = getRemovedActiveEventIds(beforeEvents, afterEvents);
    clearRemovedStockIndexFactors(state, removedEventIds);
    clearRemovedTechProgressEventFactors(state, removedEventIds);
}
