import { describe, it, expect } from 'vitest';
import { deserializeGameState } from '../gameStateDeserializer';
import { minimalGameState, minimalCompany } from '../../ai/__tests__/aiTestHelpers';
import { TimeControlImpl } from '../../time/TimeControl';
import { serializeGameState } from '../gameStateSerializer';

describe('deserializeGameState', () => {
    it('returns input unchanged when companies is already a Map', () => {
        const state = minimalGameState();
        state.timeControl = new TimeControlImpl(1);
        state.companies.set('c1', minimalCompany({ id: 'c1' }));
        const result = deserializeGameState(state);
        expect(result).toBe(state);
        expect(result.companies).toBe(state.companies);
    });

    it('converts serialized object to Map-based GameState', () => {
        const state = minimalGameState();
        state.timeControl = new TimeControlImpl(1);
        state.companies.set('c1', minimalCompany({ id: 'c1' }));
        const serialized = serializeGameState(state);
        const restored = deserializeGameState(serialized);
        expect(restored.companies instanceof Map).toBe(true);
        expect(restored.proposals instanceof Map).toBe(true);
        expect(restored.currentDate instanceof Date).toBe(true);
        expect(restored.timeControl).toBeInstanceOf(TimeControlImpl);
    });

    it('preserves events when present in serialized data', () => {
        const serialized = {
            companies: {},
            proposals: {},
            currentDate: '2035-06-01',
            timeControl: { baseRate: 1, playerVotes: {} },
            eventLog: [],
            events: [{ id: 'e1', name: 'Test Event' }],
            macro: {},
            macroHistory: []
        };
        const restored = deserializeGameState(serialized as any);
        expect(restored.events).toHaveLength(1);
        expect(restored.events[0]).toEqual({ id: 'e1', name: 'Test Event' });
    });

    it('uses empty events array when events absent', () => {
        const serialized = {
            companies: {},
            proposals: {},
            currentDate: '2035-06-01',
            timeControl: { baseRate: 1, playerVotes: {} },
            eventLog: [],
            macro: {},
            macroHistory: []
        };
        const restored = deserializeGameState(serialized as any);
        expect(restored.events).toEqual([]);
    });
});
