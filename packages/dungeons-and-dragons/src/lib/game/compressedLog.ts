import type { EventLog, GameEvent } from './types';
import { COMPRESS_EVENT_THRESHOLD } from './constants';

export function shouldCompressLog(log: EventLog): boolean {
    return log.recentEvents.length >= COMPRESS_EVENT_THRESHOLD;
}

export function mergeCompressedSummary(log: EventLog, newParagraph: string): EventLog {
    const trimmed = newParagraph.trim();
    if (!trimmed) return log;
    const compressedSummary = log.compressedSummary
        ? `${log.compressedSummary}\n\n${trimmed}`
        : trimmed;
    return {
        compressedSummary,
        recentEvents: []
    };
}

export function trimRecentEventsForPrompt(events: GameEvent[], max: number): GameEvent[] {
    if (events.length <= max) return events;
    return events.slice(-max);
}
