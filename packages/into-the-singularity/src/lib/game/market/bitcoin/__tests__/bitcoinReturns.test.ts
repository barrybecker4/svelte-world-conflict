import { describe, it, expect } from 'vitest';
import {
    getBtcScarcityUtilizationPremium,
    getHalvingCycleBoost,
    calculateBitcoinReturnAdjustment
} from '../bitcoinReturns';
import type { MacroState } from '$lib/game/types';

function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        bitcoinAdoption: 10,
        interestRate: 0.04,
        inflationRate: 0.02,
        fearIndex: 50,
        fiatConfidence: 50,
        gdpGrowthRate: 0.02,
        marketSentiment: 0.5,
        aiProductivityGain: 0.01,
        yearsElapsed: 0,
        yearsOnBtcStandard: 0,
        btcCirculatingSupply: 18_700_000,
        companyBtcHoldings: 0,
        globalGdp: 100_000_000_000_000,
        cumulativeInflation: 0,
        ...overrides
    } as MacroState;
}

describe('getBtcScarcityUtilizationPremium', () => {
    it('returns 0 when utilization below threshold', () => {
        expect(getBtcScarcityUtilizationPremium(0)).toBe(0);
        expect(getBtcScarcityUtilizationPremium(0.2)).toBe(0);
    });

    it('returns moderate premium at 50% utilization', () => {
        const premium = getBtcScarcityUtilizationPremium(0.5);
        expect(premium).toBeGreaterThan(0);
        expect(premium).toBeLessThan(0.2);
    });

    it('returns strong premium at 80% utilization', () => {
        const premium = getBtcScarcityUtilizationPremium(0.8);
        expect(premium).toBeGreaterThan(0.15);
        expect(premium).toBeLessThan(0.6);
    });

    it('returns strongest premium at 100% utilization', () => {
        const premium = getBtcScarcityUtilizationPremium(1.0);
        expect(premium).toBe(1);
    });

    it('increases smoothly with utilization', () => {
        const p25 = getBtcScarcityUtilizationPremium(0.25);
        const p50 = getBtcScarcityUtilizationPremium(0.5);
        const p70 = getBtcScarcityUtilizationPremium(0.7);
        const p90 = getBtcScarcityUtilizationPremium(0.9);
        const p100 = getBtcScarcityUtilizationPremium(1.0);
        expect(p25).toBeLessThanOrEqual(p50);
        expect(p50).toBeLessThanOrEqual(p70);
        expect(p70).toBeLessThanOrEqual(p90);
        expect(p90).toBeLessThanOrEqual(p100);
    });
});

describe('getHalvingCycleBoost', () => {
    it('returns 0 when more than 4 years since last halving', () => {
        // 2061 is 5 years after 2056 halving (last in array); 2062 same
        expect(getHalvingCycleBoost(2061)).toBe(0);
        expect(getHalvingCycleBoost(2062)).toBe(0);
    });

    it('returns positive boost in halving year and shortly after', () => {
        const y2024 = getHalvingCycleBoost(2024);
        const y2025 = getHalvingCycleBoost(2025);
        expect(y2024).toBeGreaterThan(0);
        expect(y2025).toBeGreaterThan(0);
    });

    it('diminishes with each halving cycle', () => {
        const firstCycle = getHalvingCycleBoost(2025);
        const laterCycle = getHalvingCycleBoost(2029);
        expect(laterCycle).toBeLessThanOrEqual(firstCycle);
    });
});

describe('calculateBitcoinReturnAdjustment', () => {
    it('returns value in [-0.15, 0.5] range', () => {
        const macro = makeMacro();
        const adj = calculateBitcoinReturnAdjustment(macro, 100_000, 2028, 0.1);
        expect(adj).toBeGreaterThanOrEqual(-0.15);
        expect(adj).toBeLessThanOrEqual(0.5);
    });

    it('higher adoption increases adjustment', () => {
        const lowAdoption = calculateBitcoinReturnAdjustment(makeMacro({ bitcoinAdoption: 5 }), 100_000, 2028, 0);
        const highAdoption = calculateBitcoinReturnAdjustment(makeMacro({ bitcoinAdoption: 50 }), 100_000, 2028, 0);
        expect(highAdoption).toBeGreaterThan(lowAdoption);
    });

    it('higher AI workforce share increases adjustment', () => {
        const zeroAi = calculateBitcoinReturnAdjustment(makeMacro(), 100_000, 2028, 0);
        const highAi = calculateBitcoinReturnAdjustment(makeMacro(), 100_000, 2028, 0.8);
        expect(highAi).toBeGreaterThan(zeroAi);
    });
});
