import { describe, it, expect } from 'vitest';
import { evaluateProposalForAI } from '../AiProposalDecision';
import { minimalCompany, minimalGameState } from './aiTestHelpers';

function gameStateWithCompanies(
    aiCompany: ReturnType<typeof minimalCompany>,
    fromCompany: ReturnType<typeof minimalCompany>
) {
    const state = minimalGameState();
    state.companies.set(aiCompany.id, aiCompany);
    state.companies.set(fromCompany.id, fromCompany);
    return state;
}

describe('evaluateProposalForAI', () => {
    it('returns decline when AI company is missing', () => {
        const state = minimalGameState();
        const from = minimalCompany({ id: 'from' });
        state.companies.set(from.id, from);
        const proposal = {
            id: 'prop1',
            type: 'acquisition' as const,
            fromPlayerId: from.id,
            toPlayerId: 'missing-ai',
            terms: { acquisitionPrice: 1_000_000 },
            status: 'pending' as const,
            createdAt: new Date(0),
            expiresAt: new Date(0),
        };
        expect(evaluateProposalForAI(proposal, state, 'missing-ai').response).toBe('decline');
    });

    it('returns decline when from company is missing', () => {
        const ai = minimalCompany({ id: 'ai' });
        const state = minimalGameState();
        state.companies.set(ai.id, ai);
        const proposal = {
            id: 'prop1',
            type: 'acquisition' as const,
            fromPlayerId: 'missing-from',
            toPlayerId: ai.id,
            terms: { acquisitionPrice: 1_000_000 },
            status: 'pending' as const,
            createdAt: new Date(0),
            expiresAt: new Date(0),
        };
        expect(evaluateProposalForAI(proposal, state, ai.id).response).toBe('decline');
    });

    it('returns accept for alliance', () => {
        const ai = minimalCompany({ id: 'ai' });
        const from = minimalCompany({ id: 'from' });
        const state = gameStateWithCompanies(ai, from);
        const proposal = {
            id: 'prop1',
            type: 'alliance' as const,
            fromPlayerId: from.id,
            toPlayerId: ai.id,
            terms: {},
            status: 'pending' as const,
            createdAt: new Date(0),
            expiresAt: new Date(0),
        };
        expect(evaluateProposalForAI(proposal, state, ai.id).response).toBe('accept');
    });

    it('returns accept for trade', () => {
        const ai = minimalCompany({ id: 'ai' });
        const from = minimalCompany({ id: 'from' });
        const state = gameStateWithCompanies(ai, from);
        const proposal = {
            id: 'prop1',
            type: 'trade' as const,
            fromPlayerId: from.id,
            toPlayerId: ai.id,
            terms: {},
            status: 'pending' as const,
            createdAt: new Date(0),
            expiresAt: new Date(0),
        };
        expect(evaluateProposalForAI(proposal, state, ai.id).response).toBe('accept');
    });
});
