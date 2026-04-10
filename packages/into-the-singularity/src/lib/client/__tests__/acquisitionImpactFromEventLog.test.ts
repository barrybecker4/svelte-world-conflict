import { describe, it, expect } from 'vitest';
import { findNextUnseenAcquisitionImpactForAcquirer } from '../acquisitionImpactFromEventLog';
import type { GameEvent } from '$lib/game/types';

const impact = {
    targetCompanyId: 't1',
    targetCompanyName: 'T',
    rows: [],
    stakeRows: [],
    milestonesGained: 0,
    patentsGained: 0
};

function dealEvent(
    id: string,
    fromCompanyId: string,
    timestamp: Date,
    opts?: { includeImpact?: boolean }
): GameEvent {
    return {
        id,
        type: 'player_deal',
        timestamp,
        title: 'Acquisition',
        description: 'x',
        data: {
            dealType: 'acquisition',
            fromCompanyId,
            toCompanyId: 't1',
            fromCompanyName: 'A',
            toCompanyName: 'T',
            ...(opts?.includeImpact !== false ? { acquisitionImpact: impact } : {})
        }
    };
}

describe('findNextUnseenAcquisitionImpactForAcquirer', () => {
    const start = new Date('2030-01-01T00:00:00Z');

    it('returns null when no matching events', () => {
        const seen = new Set<string>();
        const log: GameEvent[] = [dealEvent('e1', 'other', new Date('2030-01-02Z'))];
        expect(findNextUnseenAcquisitionImpactForAcquirer(log, start, seen, 'acq')).toBeNull();
    });

    it('returns first unseen acquisition for acquirer', () => {
        const seen = new Set<string>();
        const log: GameEvent[] = [
            dealEvent('e1', 'acq', new Date('2030-01-02Z')),
            dealEvent('e2', 'acq', new Date('2030-01-03Z'))
        ];
        const r = findNextUnseenAcquisitionImpactForAcquirer(log, start, seen, 'acq');
        expect(r).not.toBeNull();
        expect(r!.eventId).toBe('e1');
        expect(r!.impact).toEqual(impact);
    });

    it('skips events without acquisitionImpact payload', () => {
        const seen = new Set<string>();
        const log: GameEvent[] = [dealEvent('e1', 'acq', new Date('2030-01-02Z'), { includeImpact: false })];
        expect(findNextUnseenAcquisitionImpactForAcquirer(log, start, seen, 'acq')).toBeNull();
    });

    it('skips ids already seen', () => {
        const seen = new Set<string>(['e1']);
        const log: GameEvent[] = [dealEvent('e1', 'acq', new Date('2030-01-02Z'))];
        expect(findNextUnseenAcquisitionImpactForAcquirer(log, start, seen, 'acq')).toBeNull();
    });
});
