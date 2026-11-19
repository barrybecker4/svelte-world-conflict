import { describe, it, expect } from 'vitest';
import type { GameEvent } from '#lib/game/types.js';
import {
    getEventLogAftermathCardFields,
    getGameEventLogBodyDescription,
    getGameEventLogDescription,
    getGameEventLogTitle
} from '../gameEventLogDisplay';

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

describe('getGameEventLogBodyDescription', () => {
    it('excludes multiplier appendix for tech_unlock', () => {
        const e = ev({
            id: 'tu1',
            type: 'tech_unlock',
            title: 'M',
            description: 'ignored',
            data: {
                milestone: 'quantum_100_qubits',
                multiplierEffects: ['Semiconductors TAM (+20.0%)']
            }
        });
        expect(getGameEventLogBodyDescription(e)).toContain('100 logical qubits');
        expect(getGameEventLogBodyDescription(e)).not.toContain('Multiplier impacts');
    });
});

describe('getEventLogAftermathCardFields', () => {
    it('returns multiplier-only card for tech_unlock with stored lines', () => {
        const e = ev({
            id: 'tu2',
            type: 'tech_unlock',
            title: 'M',
            description: 'd',
            data: {
                milestone: 'quantum_100_qubits',
                multiplierEffects: ['Semiconductors TAM (+20.0%)']
            }
        });
        const card = getEventLogAftermathCardFields(e);
        expect(card?.multiplierEffects).toEqual(['Semiconductors TAM (+20.0%)']);
        expect(card?.consequence).toBe('');
    });

    it('returns multiplier-only card for black_swan with Global progress line', () => {
        const e = ev({
            id: 'bs1',
            type: 'black_swan',
            title: 'Refugee Crisis',
            description: 'Mass displacement.',
            data: {
                eventId: 'refugee_crisis',
                multiplierEffects: ['Global progress (-3.0%)']
            }
        });
        const card = getEventLogAftermathCardFields(e);
        expect(card?.multiplierEffects).toEqual(['Global progress (-3.0%)']);
    });
});
