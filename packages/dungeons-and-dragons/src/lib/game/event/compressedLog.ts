import type { EventLog, GameEvent } from '../types';
import { COMPRESS_EVENT_THRESHOLD } from '../constants';
import { eventsForThread, eventThreadId } from './eventLogVisibility';

export function shouldCompressLog(log: EventLog): boolean {
    return log.recentEvents.length >= COMPRESS_EVENT_THRESHOLD;
}

export function shouldCompressLogForThread(log: EventLog, threadId: string): boolean {
    return eventsForThread(log, threadId).length >= COMPRESS_EVENT_THRESHOLD;
}

export function mergeCompressedSummary(log: EventLog, newParagraph: string): EventLog {
    const trimmed = newParagraph.trim();
    if (!trimmed) return log;
    const compressedSummary = log.compressedSummary
        ? `${log.compressedSummary}\n\n${trimmed}`
        : trimmed;
    return {
        compressedSummary,
        threadSummaries: log.threadSummaries,
        recentEvents: []
    };
}

export function mergeThreadCompressedSummary(
    log: EventLog,
    threadId: string,
    newParagraph: string
): EventLog {
    const trimmed = newParagraph.trim();
    const threadSummaries = { ...(log.threadSummaries ?? {}) };
    if (trimmed) {
        const prev = threadSummaries[threadId]?.trim();
        threadSummaries[threadId] = prev ? `${prev}\n\n${trimmed}` : trimmed;
    }
    const recentEvents = log.recentEvents.filter((e) => eventThreadId(e) !== threadId);
    return {
        compressedSummary: log.compressedSummary,
        threadSummaries,
        recentEvents
    };
}

export function foldThreadSummariesOnRegroup(log: EventLog): EventLog {
    const summaries = log.threadSummaries ?? {};
    const blocks = Object.values(summaries)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
    if (blocks.length === 0) return log;

    const folded = blocks.join('\n\n');
    const compressedSummary = log.compressedSummary.trim()
        ? `${log.compressedSummary.trim()}\n\n${folded}`
        : folded;

    return {
        compressedSummary,
        recentEvents: log.recentEvents
    };
}

export function trimRecentEventsForPrompt(events: GameEvent[], max: number): GameEvent[] {
    if (events.length <= max) return events;
    return events.slice(-max);
}
