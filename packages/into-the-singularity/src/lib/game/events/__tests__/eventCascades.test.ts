import { describe, expect, it, vi } from 'vitest';
import { queueCascadeTriggers } from '$lib/game/events/eventCascades';
import { BLACK_SWAN_EVENTS } from '$lib/game/events/definitions';
import type { GameState, MacroState } from '$lib/game/types';

function minimalState(): GameState {
    return {
        currentDate: new Date('2030-06-15'),
        companies: new Map(),
        config: { startDate: new Date('2030-01-01'), blackSwanMultiplier: 1 } as GameState['config'],
        macro: {
            pendingCascades: [],
            activeEvents: [],
            occurredEventIds: [],
            achievedMilestones: [],
            unemploymentRate: 0.05,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100, realEstate: 100 }
        } as unknown as MacroState,
        events: [],
        eventLog: [],
        proposals: new Map(),
        alliances: [],
        techMilestones: [],
        tickCount: 0,
        timeControl: {} as GameState['timeControl'],
        macroHistory: []
    } as unknown as GameState;
}

describe('queueCascadeTriggers', () => {
    it('queues exactly one exclusive cascade outcome', () => {
        const state = minimalState();
        const event = BLACK_SWAN_EVENTS.find((candidate) => candidate.id === 'alien_contact');
        if (!event) {
            throw new Error('alien_contact event not found');
        }
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.1);

        try {
            queueCascadeTriggers(event, state);
        } finally {
            randomSpy.mockRestore();
        }

        expect(state.macro.pendingCascades).toHaveLength(1);
        expect(state.macro.pendingCascades[0].eventId).toBe('alien_collaboration');
    });
});
