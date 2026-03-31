import { describe, expect, it } from 'vitest';
import {
    createRegimeHysteresisMemory,
    getMacroRegimeReadouts,
    getMacroRegimeReadoutsStable
} from '../regimeReadouts';
import { createMacroState } from './helpers/macroTestUtils';

/**
 * Thresholds mirror regimeReadouts.ts (keep in sync when tuning):
 * - POLICY_RATE_TIGHTENING_DELTA / WINDOW: rising history → "Fed tightening"
 * - INFLATION_STRESS_THRESHOLD 12%
 * - POST_HYPER: cumulative ≥ 1.5 and inflation < 8%
 * - BTC_DEFLATION_SIGNIFICANT 1%
 * - MARKET_STRESS_ELEVATED 0.35
 * - SCENARIO_INFLATION_VOL_HIGH 1.5
 */
describe('getMacroRegimeReadouts', () => {
    it('shows Fed tightening when policy rate rises over recent interestRateHistory (fiat)', () => {
        const macro = createMacroState({
            monetaryStandard: 'fiat',
            inflationRate: 0.03,
            cumulativeInflation: 0,
            interestRate: 0.09,
            interestRateHistory: [0.03, 0.04, 0.045, 0.05, 0.06, 0.09]
        });
        const labels = getMacroRegimeReadouts(macro).map(r => r.label);
        expect(labels).toContain('Fed tightening');
    });

    it('shows Policy easing when policy rate falls over recent history', () => {
        const macro = createMacroState({
            monetaryStandard: 'fiat',
            inflationRate: 0.02,
            cumulativeInflation: 0,
            interestRate: 0.04,
            interestRateHistory: [0.1, 0.09, 0.08, 0.07, 0.06, 0.04]
        });
        const labels = getMacroRegimeReadouts(macro).map(r => r.label);
        expect(labels).toContain('Policy easing');
    });

    it('shows Bitcoin deflation on BTC standard with material btcDeflationRate', () => {
        const macro = createMacroState({
            monetaryStandard: 'bitcoin',
            btcDeflationRate: 0.02,
            inflationRate: 0
        });
        const readouts = getMacroRegimeReadouts(macro);
        expect(readouts.map(r => r.label)).toContain('Bitcoin deflation');
        expect(readouts[0]?.label).toBe('Bitcoin deflation');
    });

    it('shows Post-hyperinflation when cumulative debasement is large and headline inflation cooled', () => {
        const macro = createMacroState({
            monetaryStandard: 'fiat',
            cumulativeInflation: 2,
            inflationRate: 0.05,
            interestRateHistory: [0.05, 0.05, 0.05, 0.05]
        });
        const labels = getMacroRegimeReadouts(macro).map(r => r.label);
        expect(labels).toContain('Post-hyperinflation');
    });

    it('shows Inflation stress when headline inflation is very high', () => {
        const macro = createMacroState({
            monetaryStandard: 'fiat',
            inflationRate: 0.14,
            cumulativeInflation: 0.1,
            interestRateHistory: [0.06, 0.06, 0.06, 0.06]
        });
        const readouts = getMacroRegimeReadouts(macro);
        expect(readouts.map(r => r.label)).toContain('Inflation stress');
        expect(readouts[0]?.label).toBe('Inflation stress');
    });

    it('shows Volatile gold when gold volatility cluster is active', () => {
        const macro = createMacroState({
            goldVolatilityClusterRemaining: 5,
            marketStress: 0
        });
        const labels = getMacroRegimeReadouts(macro).map(r => r.label);
        expect(labels).toContain('Volatile gold');
    });

    it('shows Inflation volatility (scenario) when multiplier is high', () => {
        const macro = createMacroState({});
        const labels = getMacroRegimeReadouts(macro, { inflationVolatilityMultiplier: 2 }).map(r => r.label);
        expect(labels).toContain('Inflation volatility (scenario)');
    });

    it('shows Credit stress when marketStress is elevated', () => {
        const macro = createMacroState({
            marketStress: 0.5,
            inflationRate: 0.03,
            cumulativeInflation: 0
        });
        const labels = getMacroRegimeReadouts(macro).map(r => r.label);
        expect(labels).toContain('Credit stress');
    });

    it('shows Asset regime shift when structuralRegimeShifts has remaining years', () => {
        const macro = createMacroState({
            structuralRegimeShifts: {
                test_shift: {
                    decayRate: 0.1,
                    remainingYears: 2,
                    durationYears: 5,
                    assetMultipliers: { gold: 1.2 }
                }
            }
        });
        const labels = getMacroRegimeReadouts(macro).map(r => r.label);
        expect(labels).toContain('Asset regime shift');
    });

    it('shows Fiat confidence crisis on transitional with very low confidence', () => {
        const macro = createMacroState({
            monetaryStandard: 'transitional',
            fiatConfidence: 30,
            inflationRate: 0.04,
            cumulativeInflation: 0.2
        });
        const readouts = getMacroRegimeReadouts(macro);
        expect(readouts[0]?.label).toBe('Fiat confidence crisis');
    });

    it('caps at four readouts', () => {
        const macro = createMacroState({
            monetaryStandard: 'fiat',
            inflationRate: 0.14,
            cumulativeInflation: 2,
            interestRate: 0.12,
            interestRateHistory: [0.05, 0.055, 0.06, 0.065, 0.07, 0.12],
            goldVolatilityClusterRemaining: 2,
            marketStress: 0.9,
            structuralRegimeShifts: {
                s: {
                    decayRate: 0.1,
                    remainingYears: 1,
                    durationYears: 3,
                    assetMultipliers: { stock_index: 1.1 }
                }
            }
        });
        expect(getMacroRegimeReadouts(macro, { inflationVolatilityMultiplier: 2 }).length).toBeLessThanOrEqual(4);
    });

    it('does not show Fed tightening on bitcoin standard', () => {
        const macro = createMacroState({
            monetaryStandard: 'bitcoin',
            btcDeflationRate: 0.001,
            interestRate: 0,
            interestRateHistory: [0.05, 0.06, 0.07, 0.08, 0.09, 0.1]
        });
        const labels = getMacroRegimeReadouts(macro).map(r => r.label);
        expect(labels).not.toContain('Fed tightening');
    });
});

describe('getMacroRegimeReadoutsStable (hysteresis)', () => {
    it('keeps inflation stress latched until headline falls below exit band', () => {
        let mem = createRegimeHysteresisMemory();
        let r = getMacroRegimeReadoutsStable(
            createMacroState({ monetaryStandard: 'fiat', inflationRate: 0.14, cumulativeInflation: 0 }),
            undefined,
            mem
        );
        mem = r.memory;
        expect(r.readouts.map(l => l.label)).toContain('Inflation stress');

        r = getMacroRegimeReadoutsStable(
            createMacroState({ monetaryStandard: 'fiat', inflationRate: 0.11, cumulativeInflation: 0 }),
            undefined,
            mem
        );
        mem = r.memory;
        expect(r.readouts.map(l => l.label)).toContain('Inflation stress');

        r = getMacroRegimeReadoutsStable(
            createMacroState({ monetaryStandard: 'fiat', inflationRate: 0.09, cumulativeInflation: 0 }),
            undefined,
            mem
        );
        expect(r.readouts.map(l => l.label)).not.toContain('Inflation stress');
    });

    it('does not latch volatile gold when cluster remaining is only 1', () => {
        let mem = createRegimeHysteresisMemory();
        const macro = createMacroState({ goldVolatilityClusterRemaining: 1 });
        const { readouts, memory: next } = getMacroRegimeReadoutsStable(macro, undefined, mem);
        expect(readouts.map(r => r.label)).not.toContain('Volatile gold');
        expect(next.volatileGold).toBe(false);
    });

    it('latches volatile gold when cluster remaining is at least 2', () => {
        let mem = createRegimeHysteresisMemory();
        const macro = createMacroState({ goldVolatilityClusterRemaining: 2 });
        const labels = getMacroRegimeReadoutsStable(macro, undefined, mem).readouts.map(r => r.label);
        expect(labels).toContain('Volatile gold');
    });
});
