import { describe, it, expect } from 'vitest';
import { getPolicyQuestionsForMilestone } from '../policyQuestions';
import type { PolicyDecision } from '$lib/game/types/policy';

function decision(outcome: 'yes' | 'no', questionId: string): PolicyDecision {
    return {
        questionId,
        outcome,
        effectiveProbability: 0.5,
        resolvedAt: new Date(),
        votes: {}
    };
}

describe('getPolicyQuestionsForMilestone', () => {
    it('returns only questions for the given milestone', () => {
        const decisions = new Map<string, PolicyDecision>();
        const result = getPolicyQuestionsForMilestone('ai_workers_viable', decisions);
        expect(result.length).toBeGreaterThan(0);
        expect(result.every(q => q.milestoneId === 'ai_workers_viable')).toBe(true);
        const aiOwnProperty = result.find(q => q.id === 'ai_own_property');
        expect(aiOwnProperty).toBeDefined();
    });

    it('excludes questions whose requirement is not met (dependency outcome)', () => {
        const decisionsNo = new Map<string, PolicyDecision>([['ai_own_property', decision('no', 'ai_own_property')]]);
        const resultProtoAgiNo = getPolicyQuestionsForMilestone('proto_agi', decisionsNo);
        const aiLegalPersonhood = resultProtoAgiNo.find(q => q.id === 'ai_legal_personhood');
        expect(aiLegalPersonhood).toBeUndefined();
    });

    it('includes questions when requirement is met', () => {
        const decisionsYes = new Map<string, PolicyDecision>([['ai_own_property', decision('yes', 'ai_own_property')]]);
        const result = getPolicyQuestionsForMilestone('proto_agi', decisionsYes);
        const aiLegalPersonhood = result.find(q => q.id === 'ai_legal_personhood');
        expect(aiLegalPersonhood).toBeDefined();
    });

    it('returns empty array for unknown milestone', () => {
        const decisions = new Map<string, PolicyDecision>();
        const result = getPolicyQuestionsForMilestone('nonexistent_milestone', decisions);
        expect(result).toEqual([]);
    });

    it('includes strict_crypto_regulation at advanced_llms', () => {
        const decisions = new Map<string, PolicyDecision>();
        const result = getPolicyQuestionsForMilestone('advanced_llms', decisions);
        expect(result.some(q => q.id === 'strict_crypto_regulation')).toBe(true);
    });

    it('works with PolicyDecision map (outcome field)', () => {
        const decisionsAsPolicy = new Map<string, PolicyDecision>([
            ['ai_own_property', decision('yes', 'ai_own_property')]
        ]);
        const result = getPolicyQuestionsForMilestone('proto_agi', decisionsAsPolicy);
        const aiLegalPersonhood = result.find(q => q.id === 'ai_legal_personhood');
        expect(aiLegalPersonhood).toBeDefined();
    });
});
