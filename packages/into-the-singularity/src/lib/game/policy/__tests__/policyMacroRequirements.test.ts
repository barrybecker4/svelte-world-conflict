import { describe, it, expect } from 'vitest';
import { meetsPolicyMacroRequirements, policyQuestionForMacroGate } from '../policyMacroRequirements';
import type { PolicyQuestion } from '$lib/game/types/policy';

function question(overrides: Partial<PolicyQuestion> = {}): PolicyQuestion {
    return {
        id: 'test_q',
        milestoneId: 'test',
        questionText: 'Test?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [],
        effectsNo: [],
        ...overrides
    };
}

describe('meetsPolicyMacroRequirements', () => {
    it('returns true when the question has no macro requirements', () => {
        expect(meetsPolicyMacroRequirements(question(), { fiatConfidence: 80 })).toBe(true);
        expect(meetsPolicyMacroRequirements(question(), undefined)).toBe(true);
    });

    it('returns false when macro context is missing but requirements exist', () => {
        expect(
            meetsPolicyMacroRequirements(
                question({ macroRequirements: [{ field: 'fiatConfidence', below: 50 }] }),
                undefined
            )
        ).toBe(false);
    });

    it('requires fiat confidence strictly below the threshold', () => {
        const gated = question({ macroRequirements: [{ field: 'fiatConfidence', below: 50 }] });
        expect(meetsPolicyMacroRequirements(gated, { fiatConfidence: 50 })).toBe(false);
        expect(meetsPolicyMacroRequirements(gated, { fiatConfidence: 49.9 })).toBe(true);
        expect(meetsPolicyMacroRequirements(gated, { fiatConfidence: 60 })).toBe(false);
    });

    it('uses the live catalog when pending rows lack macroRequirements on the embedded question', () => {
        const stale = question({ id: 'btc_public_obligations_btc' });
        expect(stale.macroRequirements).toBeUndefined();
        expect(
            meetsPolicyMacroRequirements(policyQuestionForMacroGate(stale), { fiatConfidence: 100 })
        ).toBe(false);
    });
});
