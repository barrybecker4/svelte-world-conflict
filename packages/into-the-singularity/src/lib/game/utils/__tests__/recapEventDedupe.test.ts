import { describe, it, expect } from 'vitest';
import { dedupeRecapEvents } from '../recapEventDedupe';
import type { GameEvent } from '#lib/game/types.js';

describe('dedupeRecapEvents', () => {
    it('keeps one game_end and one per world event id when newest-first', () => {
        const log: GameEvent[] = [
            {
                id: 'g2',
                type: 'game_end',
                timestamp: new Date('2050-01-01'),
                title: 'Game ended',
                description: 'dup'
            },
            {
                id: 'g1',
                type: 'game_end',
                timestamp: new Date('2050-01-01'),
                title: 'Game ended',
                description: 'dup'
            },
            {
                id: 'w2',
                type: 'world_event',
                timestamp: new Date('2049-12-27'),
                title: 'The Singularity',
                description: 'reached',
                data: { eventId: 'singularity' }
            },
            {
                id: 'w1',
                type: 'world_event',
                timestamp: new Date('2049-12-27'),
                title: 'The Singularity',
                description: 'reached',
                data: { eventId: 'singularity' }
            }
        ];
        const out = dedupeRecapEvents(log, 48);
        expect(out.filter(e => e.type === 'game_end')).toHaveLength(1);
        expect(out.filter(e => e.type === 'world_event')).toHaveLength(1);
    });

    it('respects maxCount after dedupe', () => {
        const log: GameEvent[] = [
            {
                id: 'a',
                type: 'tech_unlock',
                timestamp: new Date(),
                title: 'T',
                description: '',
                data: { milestone: 'm1' }
            },
            {
                id: 'b',
                type: 'tech_unlock',
                timestamp: new Date(),
                title: 'T',
                description: '',
                data: { milestone: 'm1' }
            },
            {
                id: 'c',
                type: 'tech_unlock',
                timestamp: new Date(),
                title: 'T2',
                description: '',
                data: { milestone: 'm2' }
            }
        ];
        expect(dedupeRecapEvents(log, 1)).toHaveLength(1);
    });
});
