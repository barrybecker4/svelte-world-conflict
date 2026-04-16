import { describe, it, expect } from 'vitest';
import {
    defaultAntiTechDeltaForEffect,
    policyBranchMacroImpulseScoreDeltaForEffect,
    policyBranchSingularitySlownessScoreDeltaForEffect,
    POLICY_ANTI_TECH_WEIGHTS
} from '../policyAntiTechScoring';
import type { PolicyEffectDescriptor } from '$lib/game/types/policy';

describe('defaultAntiTechDeltaForEffect', () => {
    it('scores negative techProgressMultiplier deltas', () => {
        const e: PolicyEffectDescriptor = {
            macroField: 'techProgressMultiplier_ai',
            type: 'macro_delta',
            value: -0.05,
            description: ''
        };
        expect(defaultAntiTechDeltaForEffect(e)).toBeCloseTo(
            0.05 * POLICY_ANTI_TECH_WEIGHTS.techProgressNegativeDelta,
            10
        );
    });

    it('scores fearIndex positive macro_delta using ×100 normalization', () => {
        const e: PolicyEffectDescriptor = {
            macroField: 'fearIndex',
            type: 'macro_delta',
            value: 0.03,
            description: ''
        };
        expect(defaultAntiTechDeltaForEffect(e)).toBeCloseTo(
            0.03 * 100 * POLICY_ANTI_TECH_WEIGHTS.fearIndexPositiveDeltaPerUnit,
            10
        );
    });

    it('returns 0 for gdpGrowthRate macro_delta in default anti-tech drag inference', () => {
        const pos: PolicyEffectDescriptor = {
            macroField: 'gdpGrowthRate',
            type: 'macro_delta',
            value: 0.01,
            description: ''
        };
        const neg: PolicyEffectDescriptor = {
            macroField: 'gdpGrowthRate',
            type: 'macro_delta',
            value: -0.05,
            description: ''
        };
        expect(defaultAntiTechDeltaForEffect(pos)).toBe(0);
        expect(defaultAntiTechDeltaForEffect(neg)).toBe(0);
    });

    it('branch macro impulse score: pro-tech signals are positive, anti-tech negative', () => {
        const gdpPos: PolicyEffectDescriptor = {
            macroField: 'gdpGrowthRate',
            type: 'macro_delta',
            value: 0.01,
            description: ''
        };
        const gdpNeg: PolicyEffectDescriptor = {
            macroField: 'gdpGrowthRate',
            type: 'macro_delta',
            value: -0.01,
            description: ''
        };
        const stabPos: PolicyEffectDescriptor = {
            macroField: 'politicalStability',
            type: 'macro_delta',
            value: 0.02,
            description: ''
        };
        const fearPos: PolicyEffectDescriptor = {
            macroField: 'fearIndex',
            type: 'macro_delta',
            value: 0.03,
            description: ''
        };
        expect(policyBranchMacroImpulseScoreDeltaForEffect(gdpPos)).toBeGreaterThan(0);
        expect(policyBranchMacroImpulseScoreDeltaForEffect(gdpNeg)).toBeLessThan(0);
        expect(policyBranchMacroImpulseScoreDeltaForEffect(stabPos)).toBeGreaterThan(0);
        expect(policyBranchMacroImpulseScoreDeltaForEffect(fearPos)).toBeLessThan(0);
    });

    it('slowness score is the negation of branch macro impulse score', () => {
        const e: PolicyEffectDescriptor = {
            macroField: 'gdpGrowthRate',
            type: 'macro_delta',
            value: 0.01,
            description: ''
        };
        expect(policyBranchSingularitySlownessScoreDeltaForEffect(e)).toBeCloseTo(
            -policyBranchMacroImpulseScoreDeltaForEffect(e),
            10
        );
    });

    it('branch with +GDP and +fear still nets pro-tech (matching macro impulse dominance)', () => {
        const effects: PolicyEffectDescriptor[] = [
            { macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.004, description: '' },
            { macroField: 'politicalStability', type: 'macro_delta', value: -0.01, description: '' },
            { macroField: 'fearIndex', type: 'macro_delta', value: 0.015, description: '' }
        ];
        const total = effects.reduce(
            (sum, e) => sum + policyBranchSingularitySlownessScoreDeltaForEffect(e),
            0
        );
        expect(total).toBeLessThan(0);
    });
});
