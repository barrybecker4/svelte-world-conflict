import { describe, expect, it } from 'vitest';
import type { MacroState } from '#lib/game/types.js';
import {
    cumulativeInflationDampener,
    getBtcTransitionInflationReliefTier,
    inflationSpikeCascadeMultiplier,
    transitionalInflationRateAbsoluteMax,
    transitionalPiTargetCap
} from '../btcTransitionInflationRelief';
import { applyCumulativeInflationDaily } from '../runtime/cumulativeInflation';

function transitionalMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        monetaryStandard: 'transitional',
        inflationRate: 0.12,
        cumulativeInflation: 0.5,
        occurredEventIds: [],
        ...overrides
    } as MacroState;
}

describe('getBtcTransitionInflationReliefTier', () => {
    it('returns none when not transitional', () => {
        expect(
            getBtcTransitionInflationReliefTier({
                monetaryStandard: 'fiat',
                occurredEventIds: ['btc_transition_strategic_commitment']
            } as MacroState)
        ).toBe('none');
    });

    it('returns gradual for strategic commitment', () => {
        expect(
            getBtcTransitionInflationReliefTier(
                transitionalMacro({ occurredEventIds: ['btc_transition_strategic_commitment'] })
            )
        ).toBe('gradual');
    });

    it('returns gradual for scheduled_full regime', () => {
        expect(
            getBtcTransitionInflationReliefTier(
                transitionalMacro({ btcGradualRegime: 'scheduled_full', occurredEventIds: [] })
            )
        ).toBe('gradual');
    });

    it('returns hybrid for dual anchor event', () => {
        expect(
            getBtcTransitionInflationReliefTier(
                transitionalMacro({ occurredEventIds: ['btc_transition_hybrid_dual_anchor'] })
            )
        ).toBe('hybrid');
    });

    it('prefers hybrid when both hybrid event and scheduled_full regime', () => {
        expect(
            getBtcTransitionInflationReliefTier(
                transitionalMacro({
                    btcGradualRegime: 'scheduled_full',
                    occurredEventIds: ['btc_transition_hybrid_dual_anchor']
                })
            )
        ).toBe('hybrid');
    });
});

describe('relief constants', () => {
    it('hybrid tier has stricter caps than gradual', () => {
        expect(transitionalPiTargetCap('hybrid')).toBeLessThan(transitionalPiTargetCap('gradual'));
        expect(transitionalInflationRateAbsoluteMax('hybrid')).toBeLessThan(
            transitionalInflationRateAbsoluteMax('gradual')
        );
        expect(inflationSpikeCascadeMultiplier('hybrid')).toBeLessThan(inflationSpikeCascadeMultiplier('gradual'));
        expect(cumulativeInflationDampener('hybrid')).toBeLessThan(cumulativeInflationDampener('gradual'));
    });
});

describe('applyCumulativeInflationDaily with relief tier', () => {
    it('compounds cumulative inflation more slowly under hybrid anchor', () => {
        const baseline = transitionalMacro({ occurredEventIds: [] });
        const hybrid = transitionalMacro({ occurredEventIds: ['btc_transition_hybrid_dual_anchor'] });
        applyCumulativeInflationDaily(baseline);
        applyCumulativeInflationDaily(hybrid);
        expect(hybrid.cumulativeInflation).toBeLessThan(baseline.cumulativeInflation);
    });
});
