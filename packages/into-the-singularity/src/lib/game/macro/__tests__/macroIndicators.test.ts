import { describe, it, expect, beforeEach } from 'vitest';
import {
    getMaxUnemploymentCap,
    updateUnemployment,
    calculateAIWorkforcePercentage,
    updateGDPGrowth,
    updateBitcoinAdoption
} from '../macroIndicators';
import type { MacroState, GameState } from '../../types';

const BASE_ASSET_PRICES = {
    stockIndex: 100,
    bondIndex: 100,
    gold: 100,
    bitcoin: 100,
    realEstate: 100
};

function macroForGDP(overrides: Partial<MacroState> = {}): MacroState {
    return {
        laborForce: 160_000_000,
        globalAIPopulation: {
            total: 0,
            byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 }
        },
        achievedMilestones: [],
        yearsElapsed: 0,
        unemploymentRate: 0.05,
        previousUnemploymentRate: 0.05,
        unemploymentHistory: [0.05],
        gdpGrowthRate: 0.025,
        effectiveInterestRate: 0.03,
        interestRateHistory: [0.03],
        previousAggregateWealth: 0,
        aggregateWealth: 0,
        wealthChangeRate: 0,
        assetPrices: { ...BASE_ASSET_PRICES },
        globalGdp: 100_000_000_000_000,
        aiProductivityGain: 0,
        ...overrides
    } as unknown as MacroState;
}

function minimalMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        laborForce: 160_000_000,
        globalAIPopulation: {
            total: 0,
            byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 }
        },
        achievedMilestones: [],
        unemploymentRate: 0.05,
        previousUnemploymentRate: 0.05,
        unemploymentHistory: [0.05],
        gdpGrowthRate: 0.025,
        ...overrides
    } as unknown as MacroState;
}

function minimalGameState(macro: MacroState): GameState {
    return {
        macro,
        config: {} as GameState['config'],
        companies: new Map(),
        events: [],
        eventLog: [],
        proposals: new Map(),
        alliances: [],
        techMilestones: [],
        currentDate: new Date(),
        tickCount: 0,
        timeControl: {} as GameState['timeControl'],
        macroHistory: []
    };
}

describe('getMaxUnemploymentCap', () => {
    it('returns 0.50 when AI workforce share is zero', () => {
        const macro = minimalMacro({ globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } } });
        expect(calculateAIWorkforcePercentage(macro)).toBe(0);
        expect(getMaxUnemploymentCap(macro)).toBe(0.5);
    });

    it('returns up to 0.95 when AI workforce dominates', () => {
        const macro = minimalMacro({
            laborForce: 1_000_000,
            globalAIPopulation: {
                total: 50_000_000,
                byTier: { assistant: 0, worker: 50_000_000, manager: 0, executive: 0 }
            }
        });
        const pct = calculateAIWorkforcePercentage(macro);
        expect(pct).toBeGreaterThan(0.9);
        const cap = getMaxUnemploymentCap(macro);
        expect(cap).toBeGreaterThanOrEqual(0.9);
        expect(cap).toBeLessThanOrEqual(1);
    });

    it('caps at 1.0 when AI workforce is 100%', () => {
        const macro = minimalMacro({
            laborForce: 1,
            globalAIPopulation: {
                total: 1_000_000_000,
                byTier: { assistant: 0, worker: 1_000_000_000, manager: 0, executive: 0 }
            }
        });
        expect(getMaxUnemploymentCap(macro)).toBeLessThanOrEqual(1);
    });
});

describe('updateUnemployment', () => {
    it('clamps unemployment to 50% when AI share is low and raw value would exceed', () => {
        const macro = minimalMacro({
            unemploymentRate: 0.05,
            previousUnemploymentRate: 0.05,
            unemploymentHistory: [0.05],
            gdpGrowthRate: -0.2,
            globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } }
        });
        const gameState = minimalGameState(macro);
        updateUnemployment(macro, gameState);
        expect(macro.unemploymentRate).toBeLessThanOrEqual(0.5);
    });

    it('allows unemployment above 50% when AI workforce share is high', () => {
        const macro = minimalMacro({
            laborForce: 1_000_000,
            globalAIPopulation: {
                total: 1_000_000_000,
                byTier: { assistant: 0, worker: 1_000_000_000, manager: 0, executive: 0 }
            },
            unemploymentRate: 0.05,
            previousUnemploymentRate: 0.05,
            unemploymentHistory: [0.05],
            gdpGrowthRate: -0.05
        });
        const gameState = minimalGameState(macro);
        updateUnemployment(macro, gameState);
        expect(getMaxUnemploymentCap(macro)).toBeGreaterThan(0.5);
        expect(macro.unemploymentRate).toBeGreaterThan(0.5);
    });

    it('keeps unemployment at least at floor 0.02', () => {
        const macro = minimalMacro({
            gdpGrowthRate: 0.2,
            globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } }
        });
        const gameState = minimalGameState(macro);
        updateUnemployment(macro, gameState);
        expect(macro.unemploymentRate).toBeGreaterThanOrEqual(0.02);
    });
});

describe('updateGDPGrowth', () => {
    it('yields higher gdpGrowthRate with milestones and AI gain than with none', () => {
        const baseline = macroForGDP();
        updateGDPGrowth(baseline);
        const rateWithNoTech = baseline.gdpGrowthRate;

        const withTech = macroForGDP({
            achievedMilestones: ['fusion', 'ai_workers_viable', 'advanced_batteries'],
            yearsElapsed: 5,
            aiProductivityGain: 0.04
        });
        updateGDPGrowth(withTech);
        expect(withTech.gdpGrowthRate).toBeGreaterThan(rateWithNoTech);
    });

    it('increases globalGdp meaningfully over multiple quarters with tech bias', () => {
        const macro = macroForGDP({
            achievedMilestones: ['fusion', 'ai_workers_viable'],
            yearsElapsed: 3,
            aiProductivityGain: 0.03
        });
        const initialGdp = macro.globalGdp ?? 100_000_000_000_000;
        for (let q = 0; q < 8; q++) {
            macro.previousAggregateWealth = macro.aggregateWealth ?? 0;
            updateGDPGrowth(macro);
        }
        expect(macro.globalGdp).toBeGreaterThan(initialGdp * 1.05);
    });
});

describe('updateBitcoinAdoption', () => {
    const supply = 18_700_000;
    const maxGameHoldings = supply * 0.25;

    it('increases adoption more when company BTC holdings are high', () => {
        const steps = 200;
        const initialAdoption = 20;

        const macroZero = minimalMacro({
            bitcoinAdoption: initialAdoption,
            btcCirculatingSupply: supply,
            companyBtcHoldings: 0,
            fiatConfidence: 60,
            activeEvents: []
        }) as MacroState;
        const gameStateZero = minimalGameState(macroZero);
        for (let i = 0; i < steps; i++) {
            updateBitcoinAdoption(macroZero, gameStateZero);
        }
        const adoptionAfterZero = macroZero.bitcoinAdoption;

        const macroHigh = minimalMacro({
            bitcoinAdoption: initialAdoption,
            btcCirculatingSupply: supply,
            companyBtcHoldings: 0.5 * maxGameHoldings,
            fiatConfidence: 60,
            activeEvents: []
        }) as MacroState;
        const gameStateHigh = minimalGameState(macroHigh);
        for (let i = 0; i < steps; i++) {
            updateBitcoinAdoption(macroHigh, gameStateHigh);
        }
        const adoptionAfterHigh = macroHigh.bitcoinAdoption;

        expect(adoptionAfterHigh).toBeGreaterThan(adoptionAfterZero);
    });
});
