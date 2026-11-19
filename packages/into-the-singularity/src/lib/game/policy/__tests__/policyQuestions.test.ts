import { describe, it, expect } from 'vitest';
import { getPolicyQuestionsForMilestone } from '../policyQuestions';
import type { PolicyDecision } from '#lib/game/types/policy.js';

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

    it('excludes debank_crypto unless strict_crypto_regulation is yes', () => {
        const empty = new Map<string, PolicyDecision>();
        const strictNo = new Map<string, PolicyDecision>([
            ['strict_crypto_regulation', decision('no', 'strict_crypto_regulation')]
        ]);
        expect(getPolicyQuestionsForMilestone('advanced_llms', empty).some(q => q.id === 'debank_crypto')).toBe(false);
        expect(getPolicyQuestionsForMilestone('advanced_llms', strictNo).some(q => q.id === 'debank_crypto')).toBe(
            false
        );
    });

    it('includes debank_crypto at advanced_llms when strict_crypto_regulation is yes', () => {
        const decisions = new Map<string, PolicyDecision>([
            ['strict_crypto_regulation', decision('yes', 'strict_crypto_regulation')]
        ]);
        const result = getPolicyQuestionsForMilestone('advanced_llms', decisions);
        expect(result.some(q => q.id === 'debank_crypto')).toBe(true);
    });

    it('includes debank_crypto when strict yes is only in policyOutcomeLedger (pruned policyDecisions)', () => {
        const emptyDecisions = new Map<string, PolicyDecision>();
        const ledger = new Map<string, 'yes' | 'no'>([['strict_crypto_regulation', 'yes']]);
        const result = getPolicyQuestionsForMilestone('advanced_llms', emptyDecisions, ledger);
        expect(result.some(q => q.id === 'debank_crypto')).toBe(true);
    });

    it('includes btc_monetary_framework questions at advanced_llms when macro gates are met', () => {
        const decisions = new Map<string, PolicyDecision>();
        const highFiat = getPolicyQuestionsForMilestone('advanced_llms', decisions, undefined, { fiatConfidence: 60 });
        expect(highFiat.some(q => q.id === 'btc_public_obligations_btc')).toBe(false);
        expect(highFiat.some(q => q.id === 'wealth_taxes')).toBe(true);

        const lowFiat = getPolicyQuestionsForMilestone('advanced_llms', decisions, undefined, { fiatConfidence: 49 });
        expect(lowFiat.some(q => q.id === 'btc_public_obligations_btc')).toBe(true);
        expect(lowFiat.some(q => q.id === 'wealth_taxes')).toBe(true);
    });

    it('excludes ubi_btc_levy_vs_fiat_tax until robot_value_distribution_method is no (UBI path)', () => {
        const empty = new Map<string, PolicyDecision>();
        expect(
            getPolicyQuestionsForMilestone('humanoid_1_per_100', empty).some(q => q.id === 'ubi_btc_levy_vs_fiat_tax')
        ).toBe(false);
        const withUbi = new Map<string, PolicyDecision>([
            ['robot_value_distribution_method', decision('no', 'robot_value_distribution_method')]
        ]);
        expect(
            getPolicyQuestionsForMilestone('humanoid_1_per_100', withUbi).some(q => q.id === 'ubi_btc_levy_vs_fiat_tax')
        ).toBe(true);
    });
});
