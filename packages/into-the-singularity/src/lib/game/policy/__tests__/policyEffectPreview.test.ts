import { describe, expect, it } from 'vitest';
import { ASSET_PRICE_BITCOIN_POLICY_FIELD } from '../policyEffects';
import { buildPolicyBranchPreview, formatPolicyEffectLine, labelForPolicyMacroField } from '../policyEffectPreview';
import type { PolicyQuestion } from '../../types/policy';

describe('labelForPolicyMacroField', () => {
    it('labels known macro fields', () => {
        expect(labelForPolicyMacroField('gdpGrowthRate')).toBe('GDP growth rate');
        expect(labelForPolicyMacroField('regulatoryEnvironment')).toBe('Regulatory environment (all industries)');
    });

    it('labels tech progress multiplier fields', () => {
        expect(labelForPolicyMacroField('techProgressMultiplier_quantum')).toBe('Quantum tech progress');
    });

    it('labels Bitcoin spot price field', () => {
        expect(labelForPolicyMacroField(ASSET_PRICE_BITCOIN_POLICY_FIELD)).toBe('Bitcoin spot price');
    });
});

describe('formatPolicyEffectLine', () => {
    it('includes description when present', () => {
        const line = formatPolicyEffectLine({
            macroField: 'gdpGrowthRate',
            type: 'macro_delta',
            value: -0.005,
            description: 'Test desc'
        });
        expect(line).toContain('GDP growth rate');
        expect(line).toContain('Δ');
        expect(line).toContain('Test desc');
    });

    it('scales fearIndex deltas like runtime', () => {
        const line = formatPolicyEffectLine({
            macroField: 'fearIndex',
            type: 'macro_delta',
            value: -0.02,
            description: 'Less anxiety'
        });
        expect(line).toContain('Fear index');
        expect(line).toContain('-2');
    });

    it('formats assetPriceBitcoin as multiplicative spot change', () => {
        const line = formatPolicyEffectLine({
            macroField: ASSET_PRICE_BITCOIN_POLICY_FIELD,
            type: 'macro_delta',
            value: -0.11,
            description: 'Liquidity shock'
        });
        expect(line).toContain('Bitcoin spot price');
        expect(line).toContain('-11');
        expect(line).toContain('multiplicative');
    });
});

describe('buildPolicyBranchPreview', () => {
    const quantumQuestion: PolicyQuestion = {
        id: 'quantum_crack_weapons',
        milestoneId: 'quantum_10_qubits',
        questionText: 'Q?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [
            {
                macroField: 'politicalStability',
                type: 'macro_delta',
                value: 0.02,
                description: 'Slows proliferation'
            },
            {
                macroField: 'techProgressMultiplier_quantum',
                type: 'macro_delta',
                value: -0.02,
                description: 'Slows quantum development'
            }
        ],
        effectsNo: [
            {
                macroField: 'techProgressMultiplier_quantum',
                type: 'macro_delta',
                value: 0.02,
                description: 'Accelerates quantum resistance'
            }
        ],
        industryTamEffectsYes: [{ target: 'finance', factor: 0.9 }]
    };

    it('includes tech multiplier and TAM lines for Yes', () => {
        const p = buildPolicyBranchPreview(quantumQuestion, 'yes');
        expect(p.effectLines.some(l => l.includes('Quantum tech progress'))).toBe(true);
        expect(p.tamLines.some(l => l.includes('Financial Services') && l.includes('-10%'))).toBe(true);
    });

    it('includes industry flavor lines when set', () => {
        const q: PolicyQuestion = {
            ...quantumQuestion,
            industryBenefitYes: ['ai_ml'],
            industryBenefitNo: ['finance']
        };
        const yes = buildPolicyBranchPreview(q, 'yes');
        expect(yes.flavorLines.some(l => l.includes('tailwinds if Yes') && l.includes('AI'))).toBe(true);
        expect(yes.flavorLines.some(l => l.includes('headwinds if Yes'))).toBe(true);
    });

    it('adds corporate tax special lines', () => {
        const q: PolicyQuestion = {
            id: 'corporate_highly_progressive_tax',
            milestoneId: 'x',
            questionText: 'Tax?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [],
            effectsNo: []
        };
        expect(buildPolicyBranchPreview(q, 'yes').specialLines.length).toBeGreaterThan(0);
        expect(buildPolicyBranchPreview(q, 'no').specialLines.length).toBeGreaterThan(0);
    });
});
