import { describe, expect, it } from 'vitest';
import { getInflationBasedProbabilityMultiplier } from '../inflationProbabilityModifiers';
import { findBlackSwanEvent } from '../processor/core';
import type { GameState, MacroState } from '#lib/game/types.js';

function makeState(macroOverrides: Partial<MacroState>): GameState {
    const macro = {
        inflationRate: 0.03,
        occurredEventIds: [] as string[],
        ...macroOverrides
    } as unknown as MacroState;
    return { macro } as unknown as GameState;
}

describe('getInflationBasedProbabilityMultiplier', () => {
    it('returns 1 for events other than austerity and hyperinflation', () => {
        const event = findBlackSwanEvent('flash_crash_stocks');
        if (!event) throw new Error('flash_crash_stocks not found');
        const state = makeState({ inflationRate: 0.5 });
        expect(getInflationBasedProbabilityMultiplier(event, state)).toBe(1);
    });

    describe('austerity', () => {
        const austerity = () => findBlackSwanEvent('austerity')!;

        it('returns 1 when inflation at or below 15%', () => {
            expect(getInflationBasedProbabilityMultiplier(austerity(), makeState({ inflationRate: 0.15 }))).toBe(1);
            expect(getInflationBasedProbabilityMultiplier(austerity(), makeState({ inflationRate: 0.1 }))).toBe(1);
        });

        it('increases with inflation above 15%', () => {
            const at20 = getInflationBasedProbabilityMultiplier(austerity(), makeState({ inflationRate: 0.2 }));
            const at40 = getInflationBasedProbabilityMultiplier(austerity(), makeState({ inflationRate: 0.4 }));
            expect(at20).toBeGreaterThan(1);
            expect(at40).toBeGreaterThan(at20);
        });

        it('caps at 4 when inflation is very high', () => {
            const m = getInflationBasedProbabilityMultiplier(austerity(), makeState({ inflationRate: 0.5 }));
            expect(m).toBeLessThanOrEqual(4);
            expect(m).toBeGreaterThanOrEqual(3);
        });
    });

    describe('hyperinflation', () => {
        const hyperinflation = () => findBlackSwanEvent('hyperinflation')!;

        it('returns 1 when inflation below 20%', () => {
            expect(getInflationBasedProbabilityMultiplier(hyperinflation(), makeState({ inflationRate: 0.19 }))).toBe(
                1
            );
        });

        it('increases with inflation above 20%', () => {
            const at25 = getInflationBasedProbabilityMultiplier(hyperinflation(), makeState({ inflationRate: 0.25 }));
            const at50 = getInflationBasedProbabilityMultiplier(hyperinflation(), makeState({ inflationRate: 0.5 }));
            expect(at25).toBeGreaterThan(1);
            expect(at50).toBeGreaterThan(at25);
        });

        it('reduces multiplier when austerity has occurred', () => {
            const withoutAusterity = getInflationBasedProbabilityMultiplier(
                hyperinflation(),
                makeState({ inflationRate: 0.4, occurredEventIds: [] })
            );
            const withAusterity = getInflationBasedProbabilityMultiplier(
                hyperinflation(),
                makeState({ inflationRate: 0.4, occurredEventIds: ['austerity'] })
            );
            expect(withAusterity).toBeLessThan(withoutAusterity);
            expect(withAusterity).toBeCloseTo(withoutAusterity * 0.5, 5);
        });

        it('reduces multiplier when btc transition strategic commitment occurred', () => {
            const base = getInflationBasedProbabilityMultiplier(
                hyperinflation(),
                makeState({
                    inflationRate: 0.4,
                    monetaryStandard: 'transitional',
                    occurredEventIds: []
                })
            );
            const anchored = getInflationBasedProbabilityMultiplier(
                hyperinflation(),
                makeState({
                    inflationRate: 0.4,
                    monetaryStandard: 'transitional',
                    occurredEventIds: ['btc_transition_strategic_commitment']
                })
            );
            expect(anchored).toBeCloseTo(base * 0.6, 5);
        });

        it('reduces multiplier more under hybrid dual anchor', () => {
            const base = getInflationBasedProbabilityMultiplier(
                hyperinflation(),
                makeState({
                    inflationRate: 0.4,
                    monetaryStandard: 'transitional',
                    occurredEventIds: []
                })
            );
            const hybrid = getInflationBasedProbabilityMultiplier(
                hyperinflation(),
                makeState({
                    inflationRate: 0.4,
                    monetaryStandard: 'transitional',
                    occurredEventIds: ['btc_transition_hybrid_dual_anchor']
                })
            );
            expect(hybrid).toBeCloseTo(base * 0.4, 5);
        });
    });
});
