import { describe, it, expect, vi } from 'vitest';
import { appendGameEndEvent } from '../lifecycle/appendGameEndEvent';
import type { GameRecord, GameState } from '#lib/game/types.js';

vi.mock('multiplayer-framework/shared', () => ({
    logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() }
}));

function gameRecord(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'g1',
        status: 'COMPLETED',
        players: [],
        gameState: null,
        createdAt: 0,
        lastUpdateAt: 0,
        ...overrides
    };
}

function gameState(overrides: Partial<GameState> = {}): GameState {
    return {
        currentDate: new Date('2040-06-15'),
        eventLog: [],
        config: {} as GameState['config'],
        macro: {} as GameState['macro'],
        companies: new Map(),
        events: [],
        proposals: new Map(),
        alliances: [],
        techMilestones: [],
        tickCount: 0,
        timeControl: {} as GameState['timeControl'],
        macroHistory: [],
        ...overrides
    } as GameState;
}

describe('appendGameEndEvent', () => {
    it('does nothing when gameRecord.status is not COMPLETED', () => {
        const state = gameState();
        const record = gameRecord({ status: 'ACTIVE' });
        appendGameEndEvent(state, record);
        expect(state.eventLog.length).toBe(0);
    });

    it('appends one game_end event with endReason and winnerCompanyName when winner exists', () => {
        const companies = new Map([['co1', { id: 'co1', name: 'Winner Co' }]]);
        const state = gameState({ companies: companies as GameState['companies'] });
        const record = gameRecord({
            status: 'COMPLETED',
            endReason: 'last_standing',
            winnerCompanyId: 'co1'
        });
        appendGameEndEvent(state, record);
        expect(state.eventLog.length).toBe(1);
        const event = state.eventLog[0];
        expect(event.type).toBe('game_end');
        expect(event.data?.endReason).toBe('last_standing');
        expect(event.data?.winnerCompanyId).toBe('co1');
        expect(event.data?.winnerCompanyName).toBe('Winner Co');
        expect(event.description).toContain('Winner Co won.');
    });

    it('appends game_end with tie description when endReason is tie', () => {
        const state = gameState();
        const record = gameRecord({ status: 'COMPLETED', endReason: 'tie' });
        appendGameEndEvent(state, record);
        expect(state.eventLog.length).toBe(1);
        expect(state.eventLog[0].description).toContain('All companies went bankrupt');
    });

    it('appends game_end with humanity_wipeout description', () => {
        const state = gameState();
        const record = gameRecord({ status: 'COMPLETED', endReason: 'humanity_wipeout' });
        appendGameEndEvent(state, record);
        expect(state.eventLog.length).toBe(1);
        expect(state.eventLog[0].description).toContain('Humanity was wiped out');
    });

    it('does not append a second game_end if one already exists', () => {
        const state = gameState({
            eventLog: [
                {
                    id: 'existing',
                    type: 'game_end',
                    timestamp: new Date('2040-01-01'),
                    title: 'Game ended',
                    description: 'Earlier'
                }
            ] as GameState['eventLog']
        });
        const record = gameRecord({ status: 'COMPLETED', endReason: 'tie' });
        appendGameEndEvent(state, record);
        expect(state.eventLog.length).toBe(1);
        expect(state.eventLog[0].id).toBe('existing');
    });
});
