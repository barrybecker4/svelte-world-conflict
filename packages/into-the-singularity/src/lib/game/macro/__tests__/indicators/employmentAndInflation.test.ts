import { describe, expect, it, vi } from 'vitest';
import {
    calculateAIWorkforcePercentage,
    getMaxUnemploymentCap,
    updateInflation,
    updateUnemployment
} from '../../macroIndicators';
import { createMacroState } from '../helpers/macroTestUtils';

describe('getMaxUnemploymentCap', () => {
    it('returns 0.50 when AI workforce share is zero', () => {
        const macro = createMacroState({
            globalAIPopulation: {
                total: 0,
                byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 }
            }
        });

        expect(calculateAIWorkforcePercentage(macro)).toBe(0);
        expect(getMaxUnemploymentCap(macro)).toBe(0.5);
    });

    it('rises when AI workforce dominates the labor force', () => {
        const macro = createMacroState({
            laborForce: 1_000_000,
            globalAIPopulation: {
                total: 50_000_000,
                byTier: { assistant: 0, worker: 50_000_000, manager: 0, executive: 0 }
            }
        });

        const aiWorkforceShare = calculateAIWorkforcePercentage(macro);
        const unemploymentCap = getMaxUnemploymentCap(macro);

        expect(aiWorkforceShare).toBeGreaterThan(0.9);
        expect(unemploymentCap).toBeGreaterThanOrEqual(0.9);
        expect(unemploymentCap).toBeLessThanOrEqual(1);
    });
});

describe('updateUnemployment', () => {
    it('clamps unemployment to 50% when AI share is low', () => {
        const macro = createMacroState({
            gdpGrowthRate: -0.2,
            globalAIPopulation: {
                total: 0,
                byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 }
            }
        });

        updateUnemployment(macro);

        expect(macro.unemploymentRate).toBeLessThanOrEqual(0.5);
    });

    it('allows unemployment above 50% when AI workforce share is high', () => {
        const macro = createMacroState({
            laborForce: 1_000_000,
            gdpGrowthRate: -0.05,
            globalAIPopulation: {
                total: 1_000_000_000,
                byTier: { assistant: 0, worker: 1_000_000_000, manager: 0, executive: 0 }
            }
        });

        updateUnemployment(macro);

        expect(getMaxUnemploymentCap(macro)).toBeGreaterThan(0.5);
        expect(macro.unemploymentRate).toBeGreaterThan(0.5);
    });

    it('keeps unemployment above the hard floor', () => {
        const macro = createMacroState({
            gdpGrowthRate: 0.2,
            globalAIPopulation: {
                total: 0,
                byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 }
            }
        });

        updateUnemployment(macro);

        expect(macro.unemploymentRate).toBeGreaterThanOrEqual(0.02);
    });
});

describe('updateInflation', () => {
    it('converts positive GDP growth into bitcoin-standard deflation', () => {
        const macro = createMacroState({
            monetaryStandard: 'bitcoin',
            gdpGrowthRate: 1
        });

        updateInflation(macro);

        expect(macro.btcDeflationRate).toBe(0.5);
        expect(macro.inflationRate).toBe(-0.5);
    });

    it('handles modest bitcoin-standard growth rates', () => {
        const macro = createMacroState({
            monetaryStandard: 'bitcoin',
            gdpGrowthRate: 0.2
        });

        updateInflation(macro);

        expect(macro.btcDeflationRate).toBeCloseTo(0.2 / 1.2, 10);
        expect(macro.inflationRate).toBeCloseTo(-0.2 / 1.2, 10);
    });

    it('allows inflation under bitcoin standard when GDP growth is negative', () => {
        const macro = createMacroState({
            monetaryStandard: 'bitcoin',
            gdpGrowthRate: -0.05
        });

        updateInflation(macro);

        expect(macro.btcDeflationRate).toBeCloseTo(-0.05 / 0.95, 10);
        expect(macro.btcDeflationRate).toBeLessThan(0);
        expect(macro.inflationRate).toBeGreaterThan(0);
    });

    it('allows runaway transitional inflation when fiat confidence collapses', () => {
        const macro = createMacroState({
            monetaryStandard: 'transitional',
            fiatConfidence: 0,
            gdpGrowthRate: 0.02
        });

        updateInflation(macro);

        expect(macro.btcDeflationRate).toBe(0);
        expect(macro.inflationRate).toBeGreaterThan(0.08);
    });

    it('pulls inflation down with stronger mean reversion when no high-inflation event is active', () => {
        const macro = createMacroState({
            monetaryStandard: 'transitional',
            inflationRate: 0.4,
            fiatConfidence: 50,
            gdpGrowthRate: 0.02,
            unemploymentRate: 0.05,
            activeEvents: []
        });
        vi.spyOn(Math, 'random').mockReturnValue(0.5);

        updateInflation(macro);

        expect(macro.inflationRate).toBeLessThan(0.4);
        expect(macro.inflationRate).toBeGreaterThanOrEqual(0.02);

        vi.restoreAllMocks();
    });

    it('skips mean reversion when inflation_spike is active so inflation stays higher than without event', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const base = {
            monetaryStandard: 'transitional' as const,
            inflationRate: 0.4,
            fiatConfidence: 50,
            gdpGrowthRate: 0.02,
            unemploymentRate: 0.05
        };
        const macroNoEvent = createMacroState({ ...base, activeEvents: [] });
        const macroWithEvent = createMacroState({
            ...base,
            activeEvents: [
                {
                    id: 'inflation_spike',
                    name: '',
                    description: '',
                    startDate: new Date(),
                    endDate: new Date('2031-01-01'),
                    severity: 3,
                    appliedEffects: []
                }
            ]
        });

        updateInflation(macroNoEvent);
        updateInflation(macroWithEvent);

        vi.restoreAllMocks();
        expect(macroWithEvent.inflationRate).toBeGreaterThan(macroNoEvent.inflationRate);
    });

    it('inflation converges toward fixed target over several months when no high-inflation event', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const macro = createMacroState({
            monetaryStandard: 'fiat',
            inflationRate: 0.08,
            fiatConfidence: 50,
            gdpGrowthRate: 0.02,
            unemploymentRate: 0.05,
            activeEvents: []
        });
        for (let i = 0; i < 24; i++) {
            updateInflation(macro);
        }
        vi.restoreAllMocks();
        expect(macro.inflationRate).toBeGreaterThanOrEqual(0.02);
        expect(macro.inflationRate).toBeLessThanOrEqual(0.08);
        expect(Math.abs(macro.inflationRate - 0.034)).toBeLessThan(0.02);
    });
});
