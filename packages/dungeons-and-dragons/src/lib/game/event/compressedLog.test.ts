import { describe, it, expect } from 'vitest';
import {
    shouldCompressLog,
    mergeCompressedSummary,
    mergeThreadCompressedSummary,
    foldThreadSummariesOnRegroup,
    shouldCompressLogForThread
} from './compressedLog';
import type { EventLog } from '../types';

describe('compressedLog', () => {
    it('should compress when threshold met', () => {
        const log: EventLog = {
            compressedSummary: '',
            recentEvents: Array.from({ length: 20 }, (_, i) => ({
                t: i,
                kind: 'travel',
                text: `event ${i}`,
                actors: []
            }))
        };
        expect(shouldCompressLog(log)).toBe(true);
    });

    it('merges summary text', () => {
        const log: EventLog = { compressedSummary: 'Earlier.', recentEvents: [] };
        const next = mergeCompressedSummary(log, 'New events.');
        expect(next.compressedSummary).toContain('Earlier.');
        expect(next.compressedSummary).toContain('New events.');
        expect(next.recentEvents).toHaveLength(0);
    });

    it('compresses only events for a thread', () => {
        const log: EventLog = {
            compressedSummary: '',
            recentEvents: [
                { t: 1, kind: 'combat', text: 'east', actors: [], threadId: 'thread-a' },
                { t: 2, kind: 'loot', text: 'west', actors: [], threadId: 'thread-b' }
            ]
        };
        expect(shouldCompressLogForThread(log, 'thread-a')).toBe(false);
        const manyEast = Array.from({ length: 20 }, (_, i) => ({
            t: i,
            kind: 'combat' as const,
            text: `east ${i}`,
            actors: [],
            threadId: 'thread-a'
        }));
        const busy: EventLog = { compressedSummary: '', recentEvents: [...manyEast, log.recentEvents[1]!] };
        expect(shouldCompressLogForThread(busy, 'thread-a')).toBe(true);

        const next = mergeThreadCompressedSummary(busy, 'thread-a', 'East summary.');
        expect(next.threadSummaries?.['thread-a']).toContain('East summary.');
        expect(next.recentEvents).toHaveLength(1);
        expect(next.recentEvents[0]!.text).toBe('west');
    });

    it('folds thread summaries on regroup', () => {
        const log: EventLog = {
            compressedSummary: 'Prologue.',
            threadSummaries: { a: 'East arc.', b: 'West arc.' },
            recentEvents: []
        };
        const next = foldThreadSummariesOnRegroup(log);
        expect(next.compressedSummary).toContain('Prologue.');
        expect(next.compressedSummary).toContain('East arc.');
        expect(next.compressedSummary).toContain('West arc.');
        expect(next.threadSummaries).toBeUndefined();
    });
});
