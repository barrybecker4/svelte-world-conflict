import { describe, it, expect } from 'vitest';
import { defaultAntiTechDeltaForEffect, POLICY_ANTI_TECH_WEIGHTS } from '../policyAntiTechScoring';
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

    it('returns 0 for unrelated macro fields', () => {
        const e: PolicyEffectDescriptor = {
            macroField: 'gdpGrowthRate',
            type: 'macro_delta',
            value: -0.05,
            description: ''
        };
        expect(defaultAntiTechDeltaForEffect(e)).toBe(0);
    });
});
