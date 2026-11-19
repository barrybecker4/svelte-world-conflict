import { describe, it, expect } from 'vitest';
import {
    applyPolicyDecisionEffects,
    ASSET_PRICE_BITCOIN_POLICY_FIELD,
    MAX_POLICY_TECH_MULTIPLIER,
    MIN_POLICY_TECH_MULTIPLIER
} from '../policyEffects';
import type { MacroState } from '#lib/game/types/macro/index.js';
import type { PolicyQuestion } from '#lib/game/types/policy.js';
import type { Industry } from '#lib/game/types/core.js';
import { INDUSTRIES } from '#lib/game/constants/index.js';
import { getMaxGdpGrowthCap } from '#lib/game/macro/macroIndicators.js';
import { TECH_CATEGORIES } from '#lib/game/techTree/techTree.js';
import { POLICY_QUESTIONS } from '../policyQuestions';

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
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 100 },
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
    it('applies multiplicative assetPriceBitcoin macro_delta to macro.assetPrices.bitcoin', () => {
        const macro = minimalMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 100 }
        });
        const question: PolicyQuestion = {
            id: 'test_btc_spot',
            milestoneId: 'test',
            questionText: 'Test?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [
                {
                    macroField: ASSET_PRICE_BITCOIN_POLICY_FIELD,
                    type: 'macro_delta',
                    value: -0.1,
                    description: 'Down'
                }
            ],
            effectsNo: []
        };
        applyPolicyDecisionEffects(macro, question, 'yes');
        expect(macro.assetPrices.bitcoin).toBeCloseTo(45_000, 5);
    });

    it('applies numeric macro_delta and clamps politicalStability to [0,1]', () => {
        const macro = minimalMacro({ politicalStability: 0.5 });
        const question: PolicyQuestion = {
            id: 'test',
            milestoneId: 'test',
            questionText: 'Test?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [{ macroField: 'politicalStability', type: 'macro_delta', value: 0.2, description: 'Up' }],
            effectsNo: []
        };
        applyPolicyDecisionEffects(macro, question, 'yes');
        expect(macro.politicalStability).toBeCloseTo(0.7, 10);
        applyPolicyDecisionEffects(macro, question, 'yes');
        expect(macro.politicalStability).toBeCloseTo(0.9, 10);
        applyPolicyDecisionEffects(macro, question, 'yes');
        expect(macro.politicalStability).toBe(1);
    });

    it('applies globalTechProgressPolicyMultiplier and clamps like category tech multipliers', () => {
        const macro = minimalMacro();
        const question: PolicyQuestion = {
            id: 'test_global',
            milestoneId: 'test',
            questionText: 'Test?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [
                {
                    macroField: 'globalTechProgressPolicyMultiplier',
                    type: 'macro_delta',
                    value: 0.08,
                    description: 'Broad R&D push'
                }
            ],
            effectsNo: []
        };
        applyPolicyDecisionEffects(macro, question, 'yes');
        expect(macro.globalTechProgressPolicyMultiplier).toBeCloseTo(1.08, 10);
    });

    it('applies techProgressMultiplier effect and clamps to configured policy bounds', () => {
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

    it('applies additional global anti-tech drag when policy effects indicate restrictive tech stance', () => {
        const macro = minimalMacro({
            techProgressMultiplier: Object.fromEntries(TECH_CATEGORIES.map(category => [category, 1.0]))
        });
        const question: PolicyQuestion = {
            id: 'restrictive_tech',
            milestoneId: 'test',
            questionText: 'Restrict?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [],
            effectsNo: [
                { macroField: 'techProgressMultiplier_ai', type: 'macro_delta', value: -0.05, description: '' },
                { macroField: 'gdpGrowthRate', type: 'macro_delta', value: -0.01, description: '' },
                { macroField: 'fearIndex', type: 'macro_delta', value: 0.03, description: '' }
            ]
        };

        applyPolicyDecisionEffects(macro, question, 'no');

        for (const category of TECH_CATEGORIES) {
            expect(macro.techProgressMultiplier?.[category] ?? 1).toBeLessThan(1);
            expect(macro.techProgressMultiplier?.[category] ?? 1).toBeGreaterThanOrEqual(MIN_POLICY_TECH_MULTIPLIER);
        }
    });

    it('uses antiTechDrag when set instead of inferred score', () => {
        const macro = minimalMacro({
            techProgressMultiplier: Object.fromEntries(TECH_CATEGORIES.map(category => [category, 1.0]))
        });
        const question: PolicyQuestion = {
            id: 'explicit_drag',
            milestoneId: 'test',
            questionText: '?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [
                {
                    macroField: 'gdpGrowthRate',
                    type: 'macro_delta',
                    value: -0.01,
                    description: '',
                    antiTechDrag: 0.5
                }
            ],
            effectsNo: []
        };

        applyPolicyDecisionEffects(macro, question, 'yes');

        for (const category of TECH_CATEGORIES) {
            expect(macro.techProgressMultiplier?.[category] ?? 1).toBeLessThan(1);
        }
    });

    it('antiTechDrag takes precedence over antiTechWeight', () => {
        const macro = minimalMacro({
            techProgressMultiplier: Object.fromEntries(TECH_CATEGORIES.map(category => [category, 1.0]))
        });
        const question: PolicyQuestion = {
            id: 'drag_wins',
            milestoneId: 'test',
            questionText: '?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [
                {
                    macroField: 'fearIndex',
                    type: 'macro_delta',
                    value: 0.1,
                    description: '',
                    antiTechDrag: 0.01,
                    antiTechWeight: 99
                }
            ],
            effectsNo: []
        };

        applyPolicyDecisionEffects(macro, question, 'yes');

        const robotics = macro.techProgressMultiplier?.robotics ?? 1;
        // Explicit antiTechDrag 0.01 dominates antiTechWeight; drag is score × scale (no inferred fear).
        expect(robotics).toBeCloseTo(1 - 0.01 * 1.15, 10);
    });

    it('scales inferred anti-tech by antiTechWeight when antiTechDrag is unset', () => {
        const macroNoWeight = minimalMacro({
            techProgressMultiplier: Object.fromEntries(TECH_CATEGORIES.map(category => [category, 1.0]))
        });
        const macroHalfFear = minimalMacro({
            techProgressMultiplier: Object.fromEntries(TECH_CATEGORIES.map(category => [category, 1.0]))
        });
        const baseQuestion: PolicyQuestion = {
            id: 'fear_only',
            milestoneId: 'test',
            questionText: '?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [{ macroField: 'fearIndex', type: 'macro_delta', value: 0.05, description: '' }],
            effectsNo: []
        };
        const weightedQuestion: PolicyQuestion = {
            ...baseQuestion,
            id: 'fear_half',
            effectsYes: [
                { macroField: 'fearIndex', type: 'macro_delta', value: 0.05, description: '', antiTechWeight: 0.5 }
            ]
        };

        applyPolicyDecisionEffects(macroNoWeight, baseQuestion, 'yes');
        applyPolicyDecisionEffects(macroHalfFear, weightedQuestion, 'yes');

        const r0 = macroNoWeight.techProgressMultiplier?.robotics ?? 1;
        const r1 = macroHalfFear.techProgressMultiplier?.robotics ?? 1;
        expect(r0).toBeLessThan(1);
        expect(r1).toBeLessThan(1);
        expect(r1).toBeGreaterThan(r0);
    });

    it('does not apply global anti-tech drag when policy branch is pro-tech', () => {
        const macro = minimalMacro({
            techProgressMultiplier: Object.fromEntries(TECH_CATEGORIES.map(category => [category, 1.0]))
        });
        const question: PolicyQuestion = {
            id: 'pro_tech',
            milestoneId: 'test',
            questionText: 'Accelerate?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [
                { macroField: 'techProgressMultiplier_ai', type: 'macro_delta', value: 0.05, description: '' },
                { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: '' },
                { macroField: 'fearIndex', type: 'macro_delta', value: -0.02, description: '' }
            ],
            effectsNo: []
        };

        applyPolicyDecisionEffects(macro, question, 'yes');

        expect(macro.techProgressMultiplier?.ai).toBeGreaterThan(1);
        // Positive category boosts now spill over more strongly into adjacent categories.
        expect(macro.techProgressMultiplier?.robotics).toBeGreaterThan(1.005);
        expect(macro.techProgressMultiplier?.energy).toBeGreaterThan(1.005);
    });

    it('clamps pro-tech stacking at MAX_POLICY_TECH_MULTIPLIER', () => {
        const macro = minimalMacro();
        const question: PolicyQuestion = {
            id: 'pro_stack',
            milestoneId: 'test',
            questionText: 'Speed up?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [{ macroField: 'techProgressMultiplier_ai', type: 'macro_delta', value: 0.3, description: '' }],
            effectsNo: []
        };

        for (let i = 0; i < 8; i++) {
            applyPolicyDecisionEffects(macro, question, 'yes');
        }

        expect(macro.techProgressMultiplier?.ai).toBe(MAX_POLICY_TECH_MULTIPLIER);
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
            effectsYes: [{ macroField: 'fearIndex', type: 'macro_delta', value: 0.05, description: '5 points' }],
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
            effectsYes: [{ macroField: 'unknownField', type: 'macro_delta', value: 1, description: 'Bad' }],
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

    it('applies regulatoryEnvironment macro_delta to every industry and clamps to [0,1]', () => {
        const macro = minimalMacro();
        const question: PolicyQuestion = {
            id: 'test',
            milestoneId: 'test',
            questionText: 'Test?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [{ macroField: 'regulatoryEnvironment', type: 'macro_delta', value: 0.2, description: '' }],
            effectsNo: []
        };
        applyPolicyDecisionEffects(macro, question, 'yes');
        for (const key of Object.keys(INDUSTRIES) as Industry[]) {
            expect(macro.regulatoryEnvironment[key]).toBeCloseTo(0.7, 10);
        }
        applyPolicyDecisionEffects(macro, question, 'yes');
        for (const key of Object.keys(INDUSTRIES) as Industry[]) {
            expect(macro.regulatoryEnvironment[key]).toBeCloseTo(0.9, 10);
        }
        applyPolicyDecisionEffects(macro, question, 'yes');
        for (const key of Object.keys(INDUSTRIES) as Industry[]) {
            expect(macro.regulatoryEnvironment[key]).toBe(1);
        }
    });

    it('applies regulatoryEnvironment macro_absolute to every industry', () => {
        const macro = minimalMacro();
        const question: PolicyQuestion = {
            id: 'test',
            milestoneId: 'test',
            questionText: 'Test?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [{ macroField: 'regulatoryEnvironment', type: 'macro_absolute', value: 0.25, description: '' }],
            effectsNo: []
        };
        applyPolicyDecisionEffects(macro, question, 'yes');
        for (const key of Object.keys(INDUSTRIES) as Industry[]) {
            expect(macro.regulatoryEnvironment[key]).toBe(0.25);
        }
    });

    it('sets corporateTaxPolicy for corporate_highly_progressive_tax id', () => {
        const base: PolicyQuestion = {
            id: 'corporate_highly_progressive_tax',
            milestoneId: 'test',
            questionText: 'Tax?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [],
            effectsNo: []
        };
        const macroYes = minimalMacro();
        applyPolicyDecisionEffects(macroYes, base, 'yes');
        expect(macroYes.corporateTaxPolicy).toBe('progressive');
        const macroNo = minimalMacro();
        applyPolicyDecisionEffects(macroNo, base, 'no');
        expect(macroNo.corporateTaxPolicy).toBe('flat');
    });

    it('applies corporate_highly_progressive_tax global tech multipliers from catalog data', () => {
        const q = POLICY_QUESTIONS.find(p => p.id === 'corporate_highly_progressive_tax');
        expect(q).toBeDefined();
        const macroYes = minimalMacro({ globalTechProgressPolicyMultiplier: 1 });
        applyPolicyDecisionEffects(macroYes, q!, 'yes');
        expect(macroYes.globalTechProgressPolicyMultiplier).toBeCloseTo(0.973, 4);
        const macroNo = minimalMacro({ globalTechProgressPolicyMultiplier: 1 });
        applyPolicyDecisionEffects(macroNo, q!, 'no');
        expect(macroNo.globalTechProgressPolicyMultiplier).toBeCloseTo(1.033, 4);
    });

    it('tech_read_thoughts yes keeps per-category tech multipliers above a floor on fresh macro', () => {
        const q = POLICY_QUESTIONS.find(p => p.id === 'tech_read_thoughts');
        expect(q).toBeDefined();
        const techProgressMultiplier = Object.fromEntries(TECH_CATEGORIES.map(c => [c, 1.0])) as Record<
            (typeof TECH_CATEGORIES)[number],
            number
        >;
        const macro = minimalMacro({
            techProgressMultiplier,
            globalTechProgressPolicyMultiplier: 1
        });
        applyPolicyDecisionEffects(macro, q!, 'yes');
        for (const c of TECH_CATEGORIES) {
            const m = macro.techProgressMultiplier?.[c] ?? 1;
            expect(m).toBeGreaterThan(0.88);
        }
    });

    it('tech_read_thoughts yes avoids extreme uniform drag when category multipliers are already low', () => {
        const q = POLICY_QUESTIONS.find(p => p.id === 'tech_read_thoughts');
        expect(q).toBeDefined();
        const techProgressMultiplier = Object.fromEntries(TECH_CATEGORIES.map(c => [c, 0.7])) as Record<
            (typeof TECH_CATEGORIES)[number],
            number
        >;
        const macro = minimalMacro({
            techProgressMultiplier,
            globalTechProgressPolicyMultiplier: 1
        });
        applyPolicyDecisionEffects(macro, q!, 'yes');
        for (const c of TECH_CATEGORIES) {
            const m = macro.techProgressMultiplier?.[c] ?? 1;
            expect(m).toBeGreaterThan(0.55);
        }
    });

    it('does not scale fearIndex when type is macro_absolute', () => {
        const macro = minimalMacro({ fearIndex: 10 });
        const question: PolicyQuestion = {
            id: 'test',
            milestoneId: 'test',
            questionText: 'Test?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [{ macroField: 'fearIndex', type: 'macro_absolute', value: 42, description: '' }],
            effectsNo: []
        };
        applyPolicyDecisionEffects(macro, question, 'yes');
        expect(macro.fearIndex).toBe(42);
    });

    it('clamps gdpGrowthRate to getMaxGdpGrowthCap when delta would exceed it', () => {
        const macro = minimalMacro({ gdpGrowthRate: 0.09 });
        const cap = getMaxGdpGrowthCap(macro);
        const question: PolicyQuestion = {
            id: 'test',
            milestoneId: 'test',
            questionText: 'Test?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [{ macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.5, description: '' }],
            effectsNo: []
        };
        applyPolicyDecisionEffects(macro, question, 'yes');
        expect(macro.gdpGrowthRate).toBeCloseTo(cap, 10);
    });

    it('applies authored tech multiplier deltas without runtime branch scaling', () => {
        const macro = minimalMacro({ techProgressMultiplier: { ai: 1 } });
        const question: PolicyQuestion = {
            id: 'test_tech_delta',
            milestoneId: 'test',
            questionText: 'Test?',
            baseProbability: 0.5,
            requirements: [],
            scenarioAxes: { techPro: 'yes' },
            effectsYes: [
                {
                    macroField: 'techProgressMultiplier_ai',
                    type: 'macro_delta',
                    value: 0.1,
                    description: ''
                }
            ],
            effectsNo: []
        };
        applyPolicyDecisionEffects(macro, question, 'yes');
        expect(macro.techProgressMultiplier!.ai).toBeCloseTo(1.1, 8);
    });
});
