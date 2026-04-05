import { describe, it, expect } from 'vitest';
import type { GameEvent } from '$lib/game/types';
import { getGameEventLogDescription, getGameEventLogTitle } from '../gameEventLogDisplay';

function ev(partial: Partial<GameEvent> & Pick<GameEvent, 'id' | 'type'>): GameEvent {
    return {
        timestamp: new Date('2030-01-01'),
        title: '',
        description: '',
        ...partial
    } as GameEvent;
}

describe('getGameEventLogTitle', () => {
    it('formats policy_resolved from data', () => {
        const e = ev({
            id: '1',
            type: 'policy_resolved',
            title: 'fallback',
            data: { questionText: 'Allow X?', outcome: 'yes' }
        });
        expect(getGameEventLogTitle(e)).toBe('Allow X? YES');
    });
});

describe('getGameEventLogDescription', () => {
    it('prefers aftermathSummary for policy_resolved', () => {
        const e = ev({
            id: '1',
            type: 'policy_resolved',
            description: 'old',
            data: { aftermathSummary: 'Full summary.', consequence: 'Short' }
        });
        expect(getGameEventLogDescription(e)).toBe('Full summary.');
    });

    it('falls back to consequence for policy_resolved', () => {
        const e = ev({
            id: '1',
            type: 'policy_resolved',
            description: 'old',
            data: { consequence: 'Only consequence' }
        });
        expect(getGameEventLogDescription(e)).toBe('Only consequence');
    });
});
