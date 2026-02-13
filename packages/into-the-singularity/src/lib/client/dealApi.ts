import type { Proposal, ProposalTerms, ProposalType } from '$lib/game/types';

export interface SendProposalParams {
    gameId: string;
    playerId: string;
    fromCompanyId: string;
    toPlayerId: string;
    type: ProposalType;
    terms: ProposalTerms;
}

export interface SendProposalResult {
    ok: true;
    aiResponse?: 'accept' | 'decline' | 'counter';
    newProposalId?: string;
    counterProposal?: Proposal;
}

export interface SendProposalError {
    ok: false;
    error: string;
}

export type SendProposalResponse = SendProposalResult | SendProposalError;

export async function sendProposal(params: SendProposalParams): Promise<SendProposalResponse> {
    const res = await fetch(`/api/game/${params.gameId}/proposal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            action: 'create',
            playerId: params.playerId,
            proposal: {
                toPlayerId: params.toPlayerId,
                fromCompanyId: params.fromCompanyId,
                type: params.type,
                terms: params.terms
            }
        })
    });
    const data = (await res.json()) as {
        error?: string;
        aiResponse?: 'accept' | 'decline' | 'counter';
        newProposalId?: string;
        counterProposal?: Proposal;
    };
    if (!res.ok) {
        return { ok: false, error: data.error ?? 'Failed to send proposal' };
    }
    return {
        ok: true,
        aiResponse: data.aiResponse,
        newProposalId: data.newProposalId,
        counterProposal: data.counterProposal
    };
}

export interface RespondToProposalParams {
    gameId: string;
    playerId: string;
    proposalId: string;
    response: 'accept' | 'decline' | 'counter';
    counterTerms?: ProposalTerms;
}

export async function respondToProposal(
    params: RespondToProposalParams
): Promise<{ ok: true } | { ok: false; error: string }> {
    const res = await fetch(`/api/game/${params.gameId}/proposal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            action: 'respond',
            playerId: params.playerId,
            response: {
                proposalId: params.proposalId,
                response: params.response,
                ...(params.counterTerms && Object.keys(params.counterTerms).length > 0
                    ? { counterTerms: params.counterTerms }
                    : {})
            }
        })
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
        return { ok: false, error: data.error ?? 'Failed to respond' };
    }
    return { ok: true };
}
