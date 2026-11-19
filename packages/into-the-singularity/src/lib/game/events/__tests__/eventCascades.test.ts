import { describe, expect, it } from 'vitest';
import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import {
    queueCascadeTriggers,
    scaledExclusiveCascadeWeight,
    scaledIndependentCascadeProbability,
    cascadeUsesNegativeOutcomeBias
} from '#lib/game/events/eventCascades.js';
import { BLACK_SWAN_EVENTS } from '#lib/game/events/definitions/index.js';
import type { BlackSwanEvent, GameState, MacroState } from '#lib/game/types.js';

function minimalState(): GameState {
    return {
        currentDate: new Date('2030-06-15'),
        companies: new Map(),
        config: {
            startDate: new Date('2030-01-01'),
            blackSwanMultiplier: 1,
            negativeOutcomeBias: 1
        } as GameState['config'],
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

function rngFixed(v: number): RandomNumberGenerator {
    return { next: () => v } as RandomNumberGenerator;
}

function rngSeq(...values: number[]): RandomNumberGenerator {
    let i = 0;
    return {
        next: () => values[i++] ?? 0
    } as RandomNumberGenerator;
}

describe('queueCascadeTriggers', () => {
    it('ai_singularity_crisis exclusive cascade can queue humanity_wipeout at low random draw', () => {
        const state = minimalState();
        const event = BLACK_SWAN_EVENTS.find(c => c.id === 'ai_singularity_crisis');
        if (!event) throw new Error('ai_singularity_crisis missing');
        queueCascadeTriggers(event, state, rngFixed(0.01));
        expect(state.macro.pendingCascades).toHaveLength(1);
        expect(state.macro.pendingCascades[0].eventId).toBe('humanity_wipeout');
    });

    it('ai_singularity_crisis exclusive cascade can queue defeat_rogue_ai in the middle band', () => {
        const state = minimalState();
        const event = BLACK_SWAN_EVENTS.find(c => c.id === 'ai_singularity_crisis');
        if (!event) throw new Error('ai_singularity_crisis missing');
        queueCascadeTriggers(event, state, rngFixed(0.85));
        expect(state.macro.pendingCascades[0].eventId).toBe('defeat_rogue_ai');
    });

    it('queues exactly one exclusive cascade outcome', () => {
        const state = minimalState();
        const event = BLACK_SWAN_EVENTS.find(candidate => candidate.id === 'alien_contact');
        if (!event) {
            throw new Error('alien_contact event not found');
        }
        queueCascadeTriggers(event, state, rngFixed(0.1));

        expect(state.macro.pendingCascades).toHaveLength(1);
        expect(state.macro.pendingCascades[0].eventId).toBe('alien_collaboration');
    });

    it('exclusive mode picks the last trigger when random draws near total weight', () => {
        const state = minimalState();
        const event = BLACK_SWAN_EVENTS.find(candidate => candidate.id === 'alien_contact');
        if (!event) throw new Error('alien_contact event not found');
        queueCascadeTriggers(event, state, rngFixed(0.99));

        expect(state.macro.pendingCascades).toHaveLength(1);
        expect(state.macro.pendingCascades[0].eventId).toBe('mistaken_alien_war');
    });

    it('does not queue when cascadeTriggers is empty', () => {
        const state = minimalState();
        const event = BLACK_SWAN_EVENTS.find(candidate => candidate.id === 'alien_collaboration');
        if (!event) throw new Error('alien_collaboration event not found');
        const noCascades: BlackSwanEvent = { ...event, cascadeTriggers: [] };

        queueCascadeTriggers(noCascades, state, rngFixed(0));

        expect(state.macro.pendingCascades).toHaveLength(0);
    });

    it('does not queue exclusive cascades when all weights are zero', () => {
        const state = minimalState();
        const event: BlackSwanEvent = {
            id: 'test_exclusive_zero',
            name: 'Test',
            description: '',
            baseProbability: 0,
            severity: 1,
            duration: { type: 'instant' },
            primaryEffects: [],
            secondaryEffects: [],
            cascadeMode: 'exclusive',
            cascadeTriggers: [
                { targetEvent: 'flash_crash_stocks', probability: 0, delay: { type: 'days', count: 1 } },
                { targetEvent: 'major_war', probability: 0, delay: { type: 'days', count: 1 } }
            ]
        };

        queueCascadeTriggers(event, state, rngFixed(0));

        expect(state.macro.pendingCascades).toHaveLength(0);
    });

    it('independent mode queues each trigger whose roll is below its probability', () => {
        const state = minimalState();
        const event = BLACK_SWAN_EVENTS.find(candidate => candidate.id === 'flash_crash_stocks');
        if (!event) throw new Error('flash_crash_stocks event not found');

        queueCascadeTriggers(event, state, rngSeq(0.1, 1));

        expect(state.macro.pendingCascades).toHaveLength(1);
        expect(state.macro.pendingCascades[0].eventId).toBe('financial_crisis');
    });

    it('nuclear_war_collapse exclusive cascade queues lost_generation_dark_age in the lower weight band', () => {
        const state = minimalState();
        const event = BLACK_SWAN_EVENTS.find(c => c.id === 'nuclear_war_collapse');
        if (!event) throw new Error('nuclear_war_collapse missing');
        queueCascadeTriggers(event, state, rngFixed(0.35));
        expect(state.macro.pendingCascades).toHaveLength(1);
        expect(state.macro.pendingCascades[0].eventId).toBe('lost_generation_dark_age');
    });

    it('nuclear_war_collapse exclusive cascade queues nuclear_war_extinction in the upper weight band', () => {
        const state = minimalState();
        const event = BLACK_SWAN_EVENTS.find(c => c.id === 'nuclear_war_collapse');
        if (!event) throw new Error('nuclear_war_collapse missing');
        queueCascadeTriggers(event, state, rngFixed(0.95));
        expect(state.macro.pendingCascades).toHaveLength(1);
        expect(state.macro.pendingCascades[0].eventId).toBe('nuclear_war_extinction');
    });
});
describe('negative outcome bias on cascade scaling', () => {
    const delay = { type: 'days' as const, count: 1 };
    const dystopiaParent = { id: 'china_leads_asi_race' } as BlackSwanEvent;
    const nonDystopiaParent = { id: 'flash_crash_stocks' } as BlackSwanEvent;

    it('detects parent in dystopia catalog', () => {
        expect(
            cascadeUsesNegativeOutcomeBias(dystopiaParent, {
                targetEvent: 'major_war',
                probability: 0.1,
                delay
            })
        ).toBe(true);
    });

    it('detects target in dystopia catalog', () => {
        expect(
            cascadeUsesNegativeOutcomeBias(nonDystopiaParent, {
                targetEvent: 'cbdc_social_credit_mesh',
                probability: 0.1,
                delay
            })
        ).toBe(true);
    });

    it('scales independent cascade probability and caps at 1', () => {
        const c = { targetEvent: 'major_war', probability: 0.6, delay };
        expect(scaledIndependentCascadeProbability(dystopiaParent, c, 2)).toBeCloseTo(1, 5);
        expect(scaledIndependentCascadeProbability(dystopiaParent, { ...c, probability: 0.2 }, 2)).toBeCloseTo(0.4, 5);
    });

    it('scales exclusive cascade weight without a 1 cap', () => {
        const c = { targetEvent: 'major_war', probability: 0.22, delay };
        expect(scaledExclusiveCascadeWeight(dystopiaParent, c, 10)).toBeCloseTo(2.2, 5);
    });
});

describe('btc transition inflation cascade discount', () => {
    const delay = { type: 'days' as const, count: 1 };
    const parent = { id: 'financial_crisis' } as BlackSwanEvent;
    const inflationSpikeTrigger = { targetEvent: 'inflation_spike', probability: 0.3, delay };
    const hyperFromSpikeParent = { id: 'inflation_spike' } as BlackSwanEvent;
    const hyperTrigger = { targetEvent: 'hyperinflation', probability: 0.5, delay };

    function stateWithOccurred(ids: string[]): GameState {
        const s = minimalState();
        s.macro.monetaryStandard = 'transitional';
        s.macro.occurredEventIds = ids;
        return s;
    }

    it('does not discount inflation_spike cascades without transition anchor', () => {
        const p = scaledIndependentCascadeProbability(parent, inflationSpikeTrigger, 1, minimalState());
        expect(p).toBeCloseTo(0.3, 5);
    });

    it('discounts inflation_spike cascades under strategic commitment', () => {
        const base = scaledIndependentCascadeProbability(parent, inflationSpikeTrigger, 1, minimalState());
        const anchored = scaledIndependentCascadeProbability(
            parent,
            inflationSpikeTrigger,
            1,
            stateWithOccurred(['btc_transition_strategic_commitment'])
        );
        expect(anchored).toBeCloseTo(base * 0.55, 5);
    });

    it('discounts inflation_spike cascades more under hybrid anchor', () => {
        const base = scaledIndependentCascadeProbability(parent, inflationSpikeTrigger, 1, minimalState());
        const hybrid = scaledIndependentCascadeProbability(
            parent,
            inflationSpikeTrigger,
            1,
            stateWithOccurred(['btc_transition_hybrid_dual_anchor'])
        );
        expect(hybrid).toBeCloseTo(base * 0.35, 5);
    });

    it('discounts hyperinflation cascade from inflation_spike parent', () => {
        const base = scaledIndependentCascadeProbability(hyperFromSpikeParent, hyperTrigger, 1, minimalState());
        const hybrid = scaledIndependentCascadeProbability(
            hyperFromSpikeParent,
            hyperTrigger,
            1,
            stateWithOccurred(['btc_transition_hybrid_dual_anchor'])
        );
        expect(hybrid).toBeCloseTo(base * 0.35, 5);
    });
});
