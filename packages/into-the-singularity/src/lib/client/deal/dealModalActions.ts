import type { Proposal, ProposalTerms } from '#lib/game/types.js';
import type { SendProposalResult } from '#lib/client/dealApi.js';

/**
 * When the AI counters, the new proposal may be inlined in the response or only arrive in state by id.
 */
export function resolvePendingCounterProposal(
    result: SendProposalResult,
    proposals: Map<string, Proposal> | undefined
): Proposal | null {
    if (!result.ok || result.aiResponse !== 'counter') return null;
    if (result.counterProposal) return result.counterProposal;
    const newId = result.newProposalId;
    if (newId && proposals?.has(newId)) return proposals.get(newId) ?? null;
    return null;
}

export function getCounterTermsPayload(
    response: 'accept' | 'decline' | 'counter',
    terms: ProposalTerms
): { counterTerms?: ProposalTerms } {
    if (response !== 'counter') return {};
    if (Object.keys(terms).length === 0) return {};
    return { counterTerms: terms };
}

/** Next step after POST create when the server returns an AI verbal outcome. */
export function nextStepAfterSendSuccess(result: SendProposalResult): 'closed' | 'aiOutcome' {
    if (!result.ok) return 'closed';
    if (!result.aiResponse) return 'closed';
    return 'aiOutcome';
}
