import { describe, it, expect } from 'vitest';
import { calculateCurrentTAM, getEffectiveGlobalGdpBtc } from '../tam';
import type { MacroState } from '#lib/game/types.js';

function baseBitcoinMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        gdpGrowthRate: 0.02,
        globalGdp: 100e12,
        globalGdpBtc: undefined,
        inflationRate: 0.02,
        interestRate: 0.04,
        unemploymentRate: 0.05,
        debtToGdp: 1,
        laborForce: 160e6,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 100_000, realEstate: 300_000 },
        marketSentiment: 0.5,
        fearIndex: 20,
        monetaryStandard: 'bitcoin',
        fiatConfidence: 90,
        bitcoinAdoption: 20,
        btcCirculatingSupply: 19.5e6,
        btcDeflationRate: 0,
        cumulativeInflation: 0,
        yearsOnBtcStandard: 0,
        btcPerDollarAtTransition: 1 / 100_000,
        achievedMilestones: [],
        achievedMilestoneDates: {},
        globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } },
        aiProductivityGain: 0,
        energyCostMultiplier: 1,
        techProgressMultiplier: {},
        globalTechProgressPolicyMultiplier: 1,
        globalPopulation: 8e9,
        populationGrowthRateMultiplier: 1,
        lifeExpectancy: 75,
        ubiAmount: 0,
        politicalStability: 0.8,
        regulatoryEnvironment: {} as MacroState['regulatoryEnvironment'],
        activeEvents: [],
        pendingCascades: [],
        policyDecisions: new Map(),
        resolvedPolicyQuestionIds: new Set(),
        pendingPolicyQuestions: [],
        yearsElapsed: 2,
        singularityReached: false,
        lastGdpUpdate: new Date(),
        lastInflationUpdate: new Date(),
        lastUnemploymentUpdate: new Date(),
        lastInterestRateUpdate: new Date(),
        lastBtcSupplyDecay: new Date(),
        interestRateHistory: [0.04],
        effectiveInterestRate: 0.04,
        marketStress: 0,
        expectedInflation: 0.02,
        expectedInterestRate: 0.04,
        unemploymentHistory: [0.05],
        previousUnemploymentRate: 0.05,
        aggregateWealth: 0,
        previousAggregateWealth: 0,
        wealthChangeRate: 0,
        assetCorrelations: {
            stockBond: 0,
            stockGold: 0,
            stockBitcoin: 0,
            stockRealEstate: 0,
            bondGold: 0,
            bondBitcoin: 0,
            bondRealEstate: 0,
            goldBitcoin: 0.1,
            goldRealEstate: 0.1,
            bitcoinRealEstate: 0.1
        },
        ...overrides
    } as MacroState;
}

describe('getEffectiveGlobalGdpBtc', () => {
    it('uses macro.globalGdpBtc when set', () => {
        const macro = baseBitcoinMacro({ globalGdpBtc: 5e6 });
        expect(getEffectiveGlobalGdpBtc(macro)).toBe(5e6);
    });

    it('derives BTC GDP from USD globalGdp when transition FX is persisted', () => {
        const macro = baseBitcoinMacro({
            globalGdpBtc: undefined,
            globalGdp: 1e15,
            btcPerDollarAtTransition: 1e-6
        });
        const eff = getEffectiveGlobalGdpBtc(macro);
        expect(eff).toBeGreaterThan(0);
        expect(Number.isFinite(eff)).toBe(true);
    });

    it('calculateCurrentTAM uses bitcoin-native path when only derived gdp is available', () => {
        const macro = baseBitcoinMacro({
            globalGdpBtc: undefined,
            globalGdp: 1e15,
            btcPerDollarAtTransition: 1e-6
        });
        const tam = calculateCurrentTAM('ai_ml', macro);
        expect(tam).toBeGreaterThan(0);
        expect(tam).toBeLessThan(1e8);
    });

    it('returns 0 when globalGdpBtc missing and no transition rate (nominal TAM path)', () => {
        const macro = baseBitcoinMacro({
            globalGdpBtc: undefined,
            btcPerDollarAtTransition: undefined,
            btcCirculatingSupply: 19.5e6
        });
        expect(getEffectiveGlobalGdpBtc(macro)).toBe(0);
    });

    it('shrinks finance TAM sharply versus other industries under Bitcoin standard', () => {
        const macro = baseBitcoinMacro({
            globalGdpBtc: 5e6,
            bitcoinAdoption: 40
        });
        const financeTam = calculateCurrentTAM('finance', macro);
        const energyTam = calculateCurrentTAM('energy', macro);
        expect(financeTam).toBeGreaterThan(0);
        expect(energyTam).toBeGreaterThan(0);
        expect(financeTam / energyTam).toBeLessThan(0.12);
    });
});
