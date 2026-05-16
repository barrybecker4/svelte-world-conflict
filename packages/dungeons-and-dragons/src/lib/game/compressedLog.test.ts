import { describe, it, expect } from 'vitest';
import { shouldCompressLog, mergeCompressedSummary } from './compressedLog';
import type { EventLog } from './types';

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
});
