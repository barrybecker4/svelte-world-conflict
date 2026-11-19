import { describe, it, expect } from 'vitest';
import { evaluateProposalForAI } from '../AiProposalDecision';
import { minimalCompany, minimalGameState } from './aiTestHelpers';
import type { Proposal } from '#lib/game/types.js';

function gameStateWithCompanies(
    aiCompany: ReturnType<typeof minimalCompany>,
    fromCompany: ReturnType<typeof minimalCompany>
) {
    const state = minimalGameState();
    state.companies.set(aiCompany.id, aiCompany);
    state.companies.set(fromCompany.id, fromCompany);
    return state;
}

function proposalFixture(overrides: Partial<Proposal>): Proposal {
    return {
        id: 'prop1',
        fromCompanyId: 'from',
        toCompanyId: 'ai',
        type: 'alliance',
        terms: {},
        status: 'pending',
        createdAt: new Date(0),
        expiresAt: new Date(0),
        ...overrides
    };
}

describe('evaluateProposalForAI', () => {
    it('returns decline when AI company is missing', () => {
        const state = minimalGameState();
        const from = minimalCompany({ id: 'from' });
        state.companies.set(from.id, from);
        const proposal = proposalFixture({
            type: 'acquisition',
            fromCompanyId: from.id,
            toCompanyId: 'missing-ai',
            terms: { acquisitionPrice: 1_000_000 }
        });
        expect(evaluateProposalForAI(proposal, state, 'missing-ai').response).toBe('decline');
    });

    it('returns decline when from company is missing', () => {
        const ai = minimalCompany({ id: 'ai' });
        const state = minimalGameState();
        state.companies.set(ai.id, ai);
        const proposal = proposalFixture({
            type: 'acquisition',
            fromCompanyId: 'missing-from',
            toCompanyId: ai.id,
            terms: { acquisitionPrice: 1_000_000 }
        });
        expect(evaluateProposalForAI(proposal, state, ai.id).response).toBe('decline');
    });

    it('returns accept for alliance when initiator is not far ahead', () => {
        const ai = minimalCompany({ id: 'ai', netWorth: 1_000_000 });
        const from = minimalCompany({ id: 'from', netWorth: 1_200_000 });
        const state = gameStateWithCompanies(ai, from);
        const proposal = proposalFixture({
            type: 'alliance',
            fromCompanyId: from.id,
            toCompanyId: ai.id
        });
        expect(evaluateProposalForAI(proposal, state, ai.id).response).toBe('accept');
    });

    it('returns decline for alliance when initiator net worth far exceeds AI (non-hard)', () => {
        const ai = minimalCompany({ id: 'ai', netWorth: 1_000_000 });
        const from = minimalCompany({ id: 'from', netWorth: 5_000_000 });
        const state = gameStateWithCompanies(ai, from);
        const proposal = proposalFixture({
            type: 'alliance',
            fromCompanyId: from.id,
            toCompanyId: ai.id
        });
        expect(evaluateProposalForAI(proposal, state, ai.id, 'medium').response).toBe('decline');
    });

    it('returns decline for alliance when initiator is extremely far ahead even on hard', () => {
        const ai = minimalCompany({ id: 'ai', netWorth: 1_000_000 });
        const from = minimalCompany({ id: 'from', netWorth: 5_000_000 });
        const state = gameStateWithCompanies(ai, from);
        const proposal = proposalFixture({
            type: 'alliance',
            fromCompanyId: from.id,
            toCompanyId: ai.id
        });
        expect(evaluateProposalForAI(proposal, state, ai.id, 'hard').response).toBe('decline');
    });

    it('returns accept for trade', () => {
        const ai = minimalCompany({ id: 'ai' });
        const from = minimalCompany({ id: 'from' });
        const state = gameStateWithCompanies(ai, from);
        const proposal = proposalFixture({
            type: 'trade',
            fromCompanyId: from.id,
            toCompanyId: ai.id,
            terms: {
                offering: [{ type: 'cash', amount: 1_000_000 }],
                requesting: [{ type: 'cash', amount: 1_000_000 }]
            }
        });
        expect(evaluateProposalForAI(proposal, state, ai.id).response).toBe('accept');
    });

    it('returns decline for unfair trade', () => {
        const ai = minimalCompany({ id: 'ai', cash: 500_000 });
        const from = minimalCompany({ id: 'from', cash: 500_000 });
        const state = gameStateWithCompanies(ai, from);
        const proposal = proposalFixture({
            type: 'trade',
            fromCompanyId: from.id,
            toCompanyId: ai.id,
            terms: {
                offering: [{ type: 'cash', amount: 100_000 }],
                requesting: [{ type: 'cash', amount: 200_000 }]
            }
        });

        expect(evaluateProposalForAI(proposal, state, ai.id).response).toBe('decline');
    });

    it('hard AI accepts marginal trades that medium would decline', () => {
        const ai = minimalCompany({ id: 'ai', cash: 500_000 });
        const from = minimalCompany({ id: 'from', cash: 500_000 });
        const state = gameStateWithCompanies(ai, from);
        const proposal = proposalFixture({
            type: 'trade',
            fromCompanyId: from.id,
            toCompanyId: ai.id,
            terms: {
                offering: [{ type: 'cash', amount: 750_000 }],
                requesting: [{ type: 'cash', amount: 1_000_000 }]
            }
        });
        expect(evaluateProposalForAI(proposal, state, ai.id, 'medium').response).toBe('decline');
        expect(evaluateProposalForAI(proposal, state, ai.id, 'hard').response).toBe('accept');
    });

    it('returns decline for underpriced business unit sale', () => {
        const ai = minimalCompany({
            id: 'ai',
            dailyRevenue: 10_000,
            trailingAnnualRevenue: 4_000_000,
            revenueGrowthRate: 0.2
        });
        const buyer = minimalCompany({ id: 'from', cash: 10_000_000 });
        const state = gameStateWithCompanies(ai, buyer);
        const proposal = proposalFixture({
            type: 'business_unit_sale',
            fromCompanyId: buyer.id,
            toCompanyId: ai.id,
            terms: {
                revenueSharePercent: 20,
                workforceSharePercent: 10,
                businessUnitPrice: 100_000
            }
        });

        expect(evaluateProposalForAI(proposal, state, ai.id).response).toBe('decline');
    });

    it('returns accept for a balanced cross_license with incoming cash', () => {
        const ai = minimalCompany({
            id: 'ai',
            techState: {
                ...minimalCompany({ id: 'ai-template' }).techState,
                unlockedMilestones: ['agi']
            } as any
        });
        const from = minimalCompany({
            id: 'from',
            techState: {
                ...minimalCompany({ id: 'from-template' }).techState,
                unlockedMilestones: ['agi']
            } as any
        });
        const state = gameStateWithCompanies(ai, from);
        const proposal = proposalFixture({
            type: 'cross_license',
            fromCompanyId: from.id,
            toCompanyId: ai.id,
            terms: {
                licensesFromInitiator: ['agi'],
                licensesFromRecipient: ['agi'],
                crossLicenseFeeFromInitiator: 25
            }
        });

        expect(evaluateProposalForAI(proposal, state, ai.id).response).toBe('accept');
    });

    it('hard AI accepts patent license fee above the strict 0.95 cap but within hard patent threshold', () => {
        const ai = minimalCompany({ id: 'ai', valuation: 5_000_000 });
        const from = minimalCompany({
            id: 'from',
            valuation: 14_000_000,
            techState: {
                ...minimalCompany({ id: 'from-pat' }).techState,
                unlockedMilestones: ['agi']
            } as any
        });
        const state = gameStateWithCompanies(ai, from);
        const suggested = 14_000_000 * 0.05 * 1.5;
        const fee = Math.ceil(suggested * 1.07);
        expect(fee * 0.95).toBeGreaterThan(suggested);
        const proposal = proposalFixture({
            type: 'patent_license',
            fromCompanyId: from.id,
            toCompanyId: ai.id,
            terms: {
                licensesFromInitiator: ['agi'],
                licenseFee: fee
            }
        });
        expect(evaluateProposalForAI(proposal, state, ai.id, 'hard').response).toBe('accept');
    });

    it('hard AI accepts cross_license ratio that medium rejects', () => {
        const ai = minimalCompany({
            id: 'ai',
            valuation: 100_000_000,
            techState: {
                ...minimalCompany({ id: 'ai-xl' }).techState,
                unlockedMilestones: ['agi']
            } as any
        });
        const from = minimalCompany({
            id: 'from',
            valuation: 79_000_000,
            techState: {
                ...minimalCompany({ id: 'from-xl' }).techState,
                unlockedMilestones: ['agi']
            } as any
        });
        const state = gameStateWithCompanies(ai, from);
        const ratio = 79 / 100;
        expect(ratio).toBeGreaterThanOrEqual(0.79);
        expect(ratio).toBeLessThan(0.8);
        const proposal = proposalFixture({
            type: 'cross_license',
            fromCompanyId: from.id,
            toCompanyId: ai.id,
            terms: {
                licensesFromInitiator: ['agi'],
                licensesFromRecipient: ['agi']
            }
        });
        expect(evaluateProposalForAI(proposal, state, ai.id, 'medium').response).toBe('decline');
        expect(evaluateProposalForAI(proposal, state, ai.id, 'hard').response).toBe('accept');
    });

    it('returns decline for a cross_license where AI gives more than it gets', () => {
        const ai = minimalCompany({
            id: 'ai',
            techState: {
                ...minimalCompany({ id: 'ai-template-2' }).techState,
                unlockedMilestones: ['agi']
            } as any
        });
        const from = minimalCompany({
            id: 'from',
            techState: {
                ...minimalCompany({ id: 'from-template-2' }).techState,
                unlockedMilestones: ['agi']
            } as any
        });
        const state = gameStateWithCompanies(ai, from);
        const proposal = proposalFixture({
            type: 'cross_license',
            fromCompanyId: from.id,
            toCompanyId: ai.id,
            terms: {
                licensesFromRecipient: ['agi'],
                crossLicenseFeeFromRecipient: 100
            }
        });

        expect(evaluateProposalForAI(proposal, state, ai.id).response).toBe('decline');
    });
});
