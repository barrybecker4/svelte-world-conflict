import { describe, it, expect } from 'vitest';
import type { EventLog } from '../types';
import {
    buildCompressedHistoryForPrompt,
    eventThreadId,
    filterEventsForThreads,
    selectEventsForPrompt
} from './eventLogVisibility';

describe('eventLogVisibility', () => {
    const log: EventLog = {
        compressedSummary: 'Opening crawl.',
        threadSummaries: {
            'thread-a': 'East road fights.',
            'thread-b': 'West crypt loot.'
        },
        recentEvents: [
            { t: 1, kind: 'travel', text: 'legacy', actors: [] },
            { t: 2, kind: 'combat', text: 'east fight', actors: [], threadId: 'thread-a' },
            { t: 3, kind: 'loot', text: 'west gold', actors: [], threadId: 'thread-b' }
        ]
    };

    it('defaults missing threadId to main', () => {
        expect(eventThreadId(log.recentEvents[0]!)).toBe('main');
    });

    it('filters events by thread', () => {
        expect(filterEventsForThreads(log.recentEvents, ['thread-a']).map((e) => e.text)).toEqual([
            'east fight'
        ]);
    });

    it('builds compressed history from global and per-thread summaries', () => {
        const block = buildCompressedHistoryForPrompt(log, ['main', 'thread-a']);
        expect(block).toContain('Opening crawl.');
        expect(block).toContain('East road fights.');
        expect(block).not.toContain('West crypt loot.');
    });

    it('selectEventsForPrompt respects thread filter and cap', () => {
        const events = selectEventsForPrompt(log, ['thread-b']);
        expect(events).toHaveLength(1);
        expect(events[0]!.text).toBe('west gold');
    });
});
