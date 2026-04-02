import { describe, expect, it, vi } from 'vitest';
import { applyPrimaryEffectsForEvent, applySecondaryEffectsForEvent } from '$lib/game/events/eventEffects';
import { findBlackSwanEvent } from '$lib/game/events/processor/core';
import type { ActiveEvent, BlackSwanEvent, GameState, MacroState } from '$lib/game/types';

function minimalState(): GameState {
    return {
        currentDate: new Date('2030-06-15'),
        companies: new Map(),
        config: { startDate: new Date('2030-01-01'), blackSwanMultiplier: 1 } as GameState['config'],
        macro: {
            activeEvents: [],
            pendingCascades: [],
            occurredEventIds: [],
            achievedMilestones: [],
            unemploymentRate: 0.05,
            inflationRate: 0.02,
            debtToGdp: 1,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100, realEstate: 100 },
            stockIndexEventFactors: {}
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

function minimalActiveEvent(): ActiveEvent {
    return {
        id: 'test_event',
        name: 'Test Event',
        description: '',
        startDate: new Date('2030-06-15'),
        endDate: new Date('2030-06-16'),
        severity: 3,
        appliedEffects: []
    };
}

const TEST_EVENT: BlackSwanEvent = {
    id: 'test_event',
    name: 'Test Event',
    description: 'Test event description.',
    baseProbability: 0,
    severity: 3,
    duration: { type: 'days', count: 1 },
    primaryEffects: [{ type: 'stock_change', factor: 0.8, description: 'Stock markets drop 20%' }],
    secondaryEffects: [
        {
            probability: 0.5,
            effect: { type: 'inflation_change', absolute: 0.03, description: 'Inflation increases 3%' },
            description: 'Secondary inflation shock'
        },
        {
            probability: 0.5,
            effect: { type: 'stock_change', factor: 0.9, description: 'Stock markets drop another 10%' },
            description: 'Secondary stock shock'
        }
    ],
    cascadeTriggers: []
};

describe('eventEffects', () => {
    it('applies primary stock effects and stores the stock factor by event id', () => {
        const state = minimalState();

        applyPrimaryEffectsForEvent(TEST_EVENT, state);

        expect(state.macro.assetPrices.stockIndex).toBeCloseTo(80);
        expect(state.macro.stockIndexEventFactors?.test_event).toBeCloseTo(0.8);
    });

    it('applies secondary effects when the probability roll succeeds', () => {
        const state = minimalState();
        const activeEvent = minimalActiveEvent();
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.1);

        try {
            applySecondaryEffectsForEvent(TEST_EVENT, state, activeEvent);
        } finally {
            randomSpy.mockRestore();
        }

        expect(state.macro.inflationRate).toBeCloseTo(0.05);
        expect(state.macro.stockIndexEventFactors?.test_event).toBeCloseTo(0.9);
        expect(activeEvent.appliedEffects).toHaveLength(2);
    });

    it('skips secondary effects when the probability roll fails', () => {
        const state = minimalState();
        const activeEvent = minimalActiveEvent();
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.9);

        try {
            applySecondaryEffectsForEvent(TEST_EVENT, state, activeEvent);
        } finally {
            randomSpy.mockRestore();
        }

        expect(state.macro.inflationRate).toBeCloseTo(0.02);
        expect(state.macro.stockIndexEventFactors).toEqual({});
        expect(activeEvent.appliedEffects).toEqual([]);
    });

    it('quantum_cryptography_break applies +15 bitcoin adoption when btc_quantum_proof occurred, -15 otherwise', () => {
        const event = findBlackSwanEvent('quantum_cryptography_break');
        expect(event).toBeDefined();
        if (!event) return;

        const stateWithProof = minimalState();
        stateWithProof.macro.occurredEventIds = ['btc_quantum_proof'];
        stateWithProof.macro.bitcoinAdoption = 20;

        const stateWithoutProof = minimalState();
        stateWithoutProof.macro.occurredEventIds = [];
        stateWithoutProof.macro.bitcoinAdoption = 20;

        applyPrimaryEffectsForEvent(event, stateWithProof);
        applyPrimaryEffectsForEvent(event, stateWithoutProof);

        expect(stateWithProof.macro.bitcoinAdoption).toBe(35);
        expect(stateWithoutProof.macro.bitcoinAdoption).toBe(5);
    });

    it('applies tech_progress_event_factor by event id', () => {
        const state = minimalState();
        const event: BlackSwanEvent = {
            id: 'eco_shock',
            name: 'Eco shock',
            description: '',
            baseProbability: 0,
            severity: 3,
            duration: { type: 'days', count: 1 },
            primaryEffects: [{ type: 'tech_progress_event_factor', factor: 0.4, description: 'R&D slows' }],
            secondaryEffects: [],
            cascadeTriggers: []
        };
        applyPrimaryEffectsForEvent(event, state);
        expect(state.macro.techProgressEventFactors?.eco_shock).toBeCloseTo(0.4);
    });

    it('hyperinflation raises gold and bitcoin prices dramatically', () => {
        const event = findBlackSwanEvent('hyperinflation');
        expect(event).toBeDefined();
        if (!event) return;

        const state = minimalState();
        state.macro.assetPrices.gold = 2000;
        state.macro.assetPrices.bitcoin = 50_000;

        applyPrimaryEffectsForEvent(event, state);

        expect(state.macro.assetPrices.gold).toBeCloseTo(2000 * 1.8);
        expect(state.macro.assetPrices.bitcoin).toBeCloseTo(50_000 * 2.1);
    });
});
