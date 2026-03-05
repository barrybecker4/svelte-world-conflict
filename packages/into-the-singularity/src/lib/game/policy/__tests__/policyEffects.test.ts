import { describe, it, expect } from 'vitest';
import { applyPolicyDecisionEffects } from '../policyEffects';
import type { MacroState } from '$lib/game/types/macro';
import type { PolicyQuestion } from '$lib/game/types/policy';
import type { Industry } from '$lib/game/types/core';
import { INDUSTRIES } from '$lib/game/constants';

function minimalMacro(overrides: Partial<MacroState> = {}): MacroState {
    const regulatoryEnvironment = Object.keys(INDUSTRIES).reduce(
        (acc, k) => {
            acc[k as Industry] = 0.5;
            return acc;
        },
        {} as Record<Industry, number>
    );
    return {
        gdpGrowthRate: 0.02,
        globalGdp: 100e12,
        inflationRate: 0.03,
        interestRate: 0.05,
        unemploymentRate: 0.05,
        debtToGdp: 0.5,
        laborForce: 160e6,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstateIndex: 100 },
        marketSentiment: 0.5,
        fearIndex: 20,
        monetaryStandard: 'fiat',
        fiatConfidence: 0.95,
        bitcoinAdoption: 10,
        btcCirculatingSupply: 19.5e6,
        btcDeflationRate: 0,
        cumulativeInflation: 0,
        yearsOnBtcStandard: 0,
        achievedMilestones: [],
        globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } },
        aiProductivityGain: 0,
        energyCostMultiplier: 1,
        techProgressMultiplier: {},
        globalPopulation: 8e9,
        populationGrowthRateMultiplier: 1,
        lifeExpectancy: 75,
        ubiAmount: 0,
        politicalStability: 0.7,
        regulatoryEnvironment,
        activeEvents: [],
        pendingCascades: [],
        policyDecisions: new Map(),
        pendingPolicyQuestions: [],
        yearsElapsed: 0,
        singularityReached: false,
        ...overrides
    } as MacroState;
}

describe('applyPolicyDecisionEffects', () => {
    it('applies numeric macro_delta and clamps politicalStability to [0,1]', () => {
        const macro = minimalMacro({ politicalStability: 0.5 });
        const question: PolicyQuestion = {
            id: 'test',
            milestoneId: 'test',
            questionText: 'Test?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [
                { macroField: 'politicalStability', type: 'macro_delta', value: 0.2, description: 'Up' }
            ],
            effectsNo: []
        };
        applyPolicyDecisionEffects(macro, question, 'yes');
        expect(macro.politicalStability).toBeCloseTo(0.7, 10);
        applyPolicyDecisionEffects(macro, question, 'yes');
        expect(macro.politicalStability).toBeCloseTo(0.9, 10);
        applyPolicyDecisionEffects(macro, question, 'yes');
        expect(macro.politicalStability).toBe(1);
    });

    it('applies techProgressMultiplier effect and clamps to [0.5, 1.5]', () => {
        const macro = minimalMacro();
        const question: PolicyQuestion = {
            id: 'test',
            milestoneId: 'test',
            questionText: 'Test?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [
                {
                    macroField: 'techProgressMultiplier_ai',
                    type: 'macro_delta',
                    value: 0.1,
                    description: 'Faster AI'
                }
            ],
            effectsNo: []
        };
        applyPolicyDecisionEffects(macro, question, 'yes');
        expect(macro.techProgressMultiplier?.ai).toBeCloseTo(1.1, 10);
        applyPolicyDecisionEffects(macro, question, 'yes');
        expect(macro.techProgressMultiplier?.ai).toBeCloseTo(1.2, 10);
    });

    it('applies effectsNo when outcome is no', () => {
        const macro = minimalMacro({ politicalStability: 0.8 });
        const question: PolicyQuestion = {
            id: 'test',
            milestoneId: 'test',
            questionText: 'Test?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [{ macroField: 'politicalStability', type: 'macro_delta', value: 0.1, description: '' }],
            effectsNo: [{ macroField: 'politicalStability', type: 'macro_delta', value: -0.1, description: '' }]
        };
        applyPolicyDecisionEffects(macro, question, 'no');
        expect(macro.politicalStability).toBeCloseTo(0.7, 10);
    });

    it('scales fearIndex delta by 100 when type is macro_delta', () => {
        const macro = minimalMacro({ fearIndex: 30 });
        const question: PolicyQuestion = {
            id: 'test',
            milestoneId: 'test',
            questionText: 'Test?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [
                { macroField: 'fearIndex', type: 'macro_delta', value: 0.05, description: '5 points' }
            ],
            effectsNo: []
        };
        applyPolicyDecisionEffects(macro, question, 'yes');
        expect(macro.fearIndex).toBe(35);
    });

    it('throws on unknown macroField', () => {
        const macro = minimalMacro();
        const question: PolicyQuestion = {
            id: 'test',
            milestoneId: 'test',
            questionText: 'Test?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [
                { macroField: 'unknownField', type: 'macro_delta', value: 1, description: 'Bad' }
            ],
            effectsNo: []
        };
        expect(() => applyPolicyDecisionEffects(macro, question, 'yes')).toThrow(
            'Unknown policy effect macroField: unknownField'
        );
    });

    it('applies industry TAM multipliers when industryTamEffectsYes/No are set', () => {
        const macro = minimalMacro();
        expect(macro.industryTAMModifiers).toBeUndefined();
        const question: PolicyQuestion = {
            id: 'test',
            milestoneId: 'test',
            questionText: 'Test?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [],
            effectsNo: [],
            industryTamEffectsYes: [
                { target: 'biotech', factor: 1.1 },
                { target: 'ai_ml', factor: 0.95 }
            ],
            industryTamEffectsNo: [{ target: 'robotics', factor: 0.9 }]
        };
        applyPolicyDecisionEffects(macro, question, 'yes');
        expect(macro.industryTAMModifiers?.biotech).toBeCloseTo(1.1, 10);
        expect(macro.industryTAMModifiers?.ai_ml).toBeCloseTo(0.95, 10);
        applyPolicyDecisionEffects(macro, question, 'no');
        expect(macro.industryTAMModifiers?.robotics).toBeCloseTo(0.9, 10);
    });
});
