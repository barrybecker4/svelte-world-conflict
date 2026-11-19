import { describe, it, expect } from 'vitest';
import {
    getBitcoinTransitionPath,
    getBitcoinTransitionPathDecision,
    hasBitcoinTransitionClockStarted,
    sampleGradualTransitionSegmentYears
} from '../bitcoinTransitionPath';
import type { MacroState } from '#lib/game/types.js';

function macro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        fiatConfidence: 60,
        cumulativeInflation: 0.2,
        debtToGdp: 1.1,
        inflationRate: 0.05,
        occurredEventIds: [],
        ...overrides
    } as MacroState;
}

describe('getBitcoinTransitionPath', () => {
    it('returns crisis when sovereign debt crisis occurred and fiat confidence is very weak', () => {
        expect(
            getBitcoinTransitionPath(macro({ occurredEventIds: ['sovereign_debt_crisis'], fiatConfidence: 28 }))
        ).toBe('crisis');
    });

    it('returns gradual when sovereign debt crisis occurred but fiat confidence is only moderately weak', () => {
        expect(
            getBitcoinTransitionPath(macro({ occurredEventIds: ['sovereign_debt_crisis'], fiatConfidence: 40 }))
        ).toBe('gradual');
    });

    it('returns gradual when sovereign debt crisis occurred but fiat confidence held up', () => {
        expect(
            getBitcoinTransitionPath(macro({ occurredEventIds: ['sovereign_debt_crisis'], fiatConfidence: 55 }))
        ).toBe('gradual');
    });

    it('returns crisis when fiat confidence is very low', () => {
        expect(getBitcoinTransitionPath(macro({ fiatConfidence: 5 }))).toBe('crisis');
    });

    it('returns gradual when fiat is weak but not collapsed', () => {
        expect(getBitcoinTransitionPath(macro({ fiatConfidence: 15 }))).toBe('gradual');
    });

    it('returns crisis when cumulative inflation is extreme', () => {
        expect(getBitcoinTransitionPath(macro({ cumulativeInflation: 6.1 }))).toBe('crisis');
    });

    it('returns gradual when cumulative inflation is elevated but below crisis tier', () => {
        expect(getBitcoinTransitionPath(macro({ cumulativeInflation: 2.3 }))).toBe('gradual');
    });

    it('returns gradual for weak fiat and moderate debt when other stressors are calm', () => {
        expect(
            getBitcoinTransitionPath(
                macro({
                    fiatConfidence: 42,
                    debtToGdp: 2.0,
                    cumulativeInflation: 0.5,
                    inflationRate: 0.12
                })
            )
        ).toBe('gradual');
    });

    it('returns gradual when macro is calm', () => {
        expect(getBitcoinTransitionPath(macro())).toBe('gradual');
    });

    it('returns crisis with reason labels when multiple predicates are true', () => {
        const decision = getBitcoinTransitionPathDecision(
            macro({
                occurredEventIds: ['sovereign_debt_crisis'],
                fiatConfidence: 19,
                cumulativeInflation: 4.2
            })
        );
        expect(decision.path).toBe('crisis');
        expect(decision.triggeredReasons).toContain('sovereign_debt_crisis_low_confidence');
        expect(decision.triggeredReasons).toContain('extreme_cumulative_inflation');
    });
});

describe('hasBitcoinTransitionClockStarted', () => {
    it('is true after crisis or gradual starter', () => {
        expect(hasBitcoinTransitionClockStarted({ occurredEventIds: ['bitcoin_standard_approaching'] })).toBe(true);
        expect(hasBitcoinTransitionClockStarted({ occurredEventIds: ['btc_transition_strategic_commitment'] })).toBe(
            true
        );
        expect(hasBitcoinTransitionClockStarted({ occurredEventIds: ['btc_transition_hybrid_dual_anchor'] })).toBe(
            true
        );
        expect(hasBitcoinTransitionClockStarted({ occurredEventIds: [] })).toBe(false);
    });
});

describe('sampleGradualTransitionSegmentYears', () => {
    it('returns four integers each at least 1 summing to 5–10', () => {
        for (let i = 0; i < 30; i++) {
            const rng = () => (Math.sin(i * 17.23) + 1) / 2;
            const segs = sampleGradualTransitionSegmentYears(rng);
            expect(segs.every(y => y >= 1)).toBe(true);
            const sum = segs[0] + segs[1] + segs[2] + segs[3];
            expect(sum).toBeGreaterThanOrEqual(5);
            expect(sum).toBeLessThanOrEqual(10);
        }
    });
});
