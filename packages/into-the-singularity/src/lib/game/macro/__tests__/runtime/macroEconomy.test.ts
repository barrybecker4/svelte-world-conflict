import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createGameState, createMacroState } from '../helpers/macroTestUtils';

const indicatorMocks = vi.hoisted(() => ({
    updateMarketSentiment: vi.fn(),
    updateFearIndexMeanReversion: vi.fn(),
    updatePoliticalStabilityMeanReversion: vi.fn(),
    updateBitcoinAdoption: vi.fn(),
    updateFiatConfidence: vi.fn(),
    checkMonetaryStandardTransition: vi.fn(),
    updateEffectiveInterestRate: vi.fn(),
    updateExpectations: vi.fn(),
    updateInflation: vi.fn(),
    updateInterestRates: vi.fn(),
    updateUnemployment: vi.fn(),
    updateDebtToGdp: vi.fn(),
    updateGDPGrowth: vi.fn(),
    updateEnergyThroughput: vi.fn(),
    updateMedianHomePriceBtc: vi.fn(),
    decayBtcCirculatingSupply: vi.fn()
}));

vi.mock('../../macroIndicators', () => indicatorMocks);

import { updateGlobalAIPopulation, updateMacroEconomy } from '../../macroEconomy';

function sumAiTiers(macro = createMacroState()): number {
    const byTier = macro.globalAIPopulation.byTier;
    return byTier.assistant + byTier.worker + byTier.manager + byTier.executive;
}

describe('updateGlobalAIPopulation', () => {
    it('keeps total aligned with the sum of tiers', () => {
        const macro = createMacroState();

        updateGlobalAIPopulation(macro, 2044);

        expect(sumAiTiers(macro)).toBe(macro.globalAIPopulation.total);
    });

    it('caps productivity gain by regime and adds cumulative milestone bonus for structured AI milestones', () => {
        const laborForce = 1_000_000_000;
        const year = 2028;
        const baseline = createMacroState({ laborForce, achievedMilestones: [] });
        updateGlobalAIPopulation(baseline, year);

        const withProto = createMacroState({ laborForce, achievedMilestones: ['proto_agi'] });
        updateGlobalAIPopulation(withProto, year);
        expect(withProto.aiProductivityGain - baseline.aiProductivityGain).toBeCloseTo(0.1, 5);
        expect(baseline.aiProductivityGain).toBeLessThanOrEqual(1);

        const withAgi = createMacroState({
            laborForce,
            achievedMilestones: ['proto_agi', 'agi']
        });
        updateGlobalAIPopulation(withAgi, year);
        expect(withAgi.aiProductivityGain).toBeLessThanOrEqual(2);
        expect(withAgi.aiProductivityGain - baseline.aiProductivityGain).toBeCloseTo(0.25, 2);

        const withAsi = createMacroState({
            laborForce,
            achievedMilestones: ['proto_agi', 'agi', 'asi']
        });
        updateGlobalAIPopulation(withAsi, year);
        expect(withAsi.aiProductivityGain).toBeLessThanOrEqual(2.5);
        expect(withAsi.aiProductivityGain).toBeGreaterThan(withAgi.aiProductivityGain);
    });
});

describe('updateMacroEconomy cadence', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('runs monthly, quarterly, fed meeting, and annual updates only when due', () => {
        const macro = createMacroState({
            lastGdpUpdate: new Date('2026-01-01'),
            lastInflationUpdate: new Date('2026-03-01'),
            lastUnemploymentUpdate: new Date('2026-01-01'),
            lastInterestRateUpdate: new Date('2026-02-01'),
            lastBtcSupplyDecay: new Date('2025-04-01')
        });
        const gameState = createGameState(macro, {
            currentDate: new Date('2026-04-15')
        });

        updateMacroEconomy(macro, gameState);

        expect(indicatorMocks.updateDebtToGdp).toHaveBeenCalledOnce();
        expect(indicatorMocks.updateGDPGrowth).toHaveBeenCalledOnce();
        expect(indicatorMocks.updateEnergyThroughput).toHaveBeenCalledOnce();
        expect(indicatorMocks.updateMedianHomePriceBtc).toHaveBeenCalledOnce();
        expect(indicatorMocks.updateInflation).toHaveBeenCalledOnce();
        expect(indicatorMocks.updateUnemployment).toHaveBeenCalledOnce();
        expect(indicatorMocks.updateInterestRates).toHaveBeenCalledOnce();
        expect(indicatorMocks.decayBtcCirculatingSupply).toHaveBeenCalledOnce();
        expect(indicatorMocks.updateBitcoinAdoption).toHaveBeenCalledOnce();
        expect(macro.interestRateHistory).toHaveLength(2);
    });

    it('skips scheduled updates when cadence thresholds are not met', () => {
        const macro = createMacroState({
            lastGdpUpdate: new Date('2026-04-01'),
            lastInflationUpdate: new Date('2026-04-01'),
            lastUnemploymentUpdate: new Date('2026-04-01'),
            lastInterestRateUpdate: new Date('2026-04-01'),
            lastBtcSupplyDecay: new Date('2026-01-15')
        });
        const gameState = createGameState(macro, {
            currentDate: new Date('2026-04-15')
        });

        updateMacroEconomy(macro, gameState);

        expect(indicatorMocks.updateDebtToGdp).not.toHaveBeenCalled();
        expect(indicatorMocks.updateGDPGrowth).not.toHaveBeenCalled();
        expect(indicatorMocks.updateEnergyThroughput).not.toHaveBeenCalled();
        expect(indicatorMocks.updateMedianHomePriceBtc).not.toHaveBeenCalled();
        expect(indicatorMocks.updateInflation).not.toHaveBeenCalled();
        expect(indicatorMocks.updateUnemployment).not.toHaveBeenCalled();
        expect(indicatorMocks.updateInterestRates).not.toHaveBeenCalled();
        expect(indicatorMocks.decayBtcCirculatingSupply).not.toHaveBeenCalled();
        expect(indicatorMocks.updateEffectiveInterestRate).toHaveBeenCalledOnce();
        expect(indicatorMocks.updateExpectations).toHaveBeenCalledOnce();
    });
});
