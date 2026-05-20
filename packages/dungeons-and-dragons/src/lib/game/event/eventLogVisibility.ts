import type { EventLog, GameEvent } from '../types';
import { RECENT_EVENTS_PROMPT_MAX } from '../constants';
import { MAIN_THREAD_ID } from '../party/partyLayout';

export function eventThreadId(event: GameEvent): string {
    return event.threadId ?? MAIN_THREAD_ID;
}

export function filterEventsForThreads(events: GameEvent[], threadIds: string[]): GameEvent[] {
    const allowed = new Set(threadIds);
    return events.filter((e) => allowed.has(eventThreadId(e)));
}

export function selectEventsForPrompt(log: EventLog, threadIds: string[]): GameEvent[] {
    return filterEventsForThreads(log.recentEvents, threadIds).slice(-RECENT_EVENTS_PROMPT_MAX);
}

export function buildCompressedHistoryForPrompt(log: EventLog, threadIds: string[]): string {
    const parts: string[] = [];
    const global = log.compressedSummary.trim();
    if (global) parts.push(global);

    const summaries = log.threadSummaries ?? {};
    for (const tid of threadIds) {
        const block = summaries[tid]?.trim();
        if (block) parts.push(block);
    }

    return parts.length > 0 ? parts.join('\n\n') : '(none yet)';
}

export function eventsForThread(log: EventLog, threadId: string): GameEvent[] {
    return log.recentEvents.filter((e) => eventThreadId(e) === threadId);
}
