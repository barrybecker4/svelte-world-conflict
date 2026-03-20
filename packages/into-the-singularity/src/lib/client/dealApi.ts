import { isRecord } from '$lib/utils/apiResponse';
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

export interface RespondToProposalParams {
    gameId: string;
    playerId: string;
    proposalId: string;
    response: 'accept' | 'decline' | 'counter';
    counterTerms?: ProposalTerms;
}

interface ProposalFetchResult {
    response: Response;
    data: unknown;
}

async function proposalFetch(gameId: string, body: object): Promise<ProposalFetchResult> {
    const url = `/api/game/${gameId}/proposal`;
    const options = {
        method: 'POST' as const,
        headers: { 'Content-Type': 'application/json' as const },
        body: JSON.stringify(body)
    };
    const response = await fetch(url, options);
    const data = await response.json().catch(() => null);
    return { response, data };
}

function parseProposalError(data: unknown): string {
    if (!isRecord(data)) return 'Failed to send proposal';
    if (typeof data.error !== 'string') return 'Failed to send proposal';
    return data.error;
}

function parseSendProposalSuccess(data: unknown): SendProposalResult | null {
    if (!isRecord(data)) return null;

    const aiResponse = data.aiResponse;
    const validAiResponse =
        aiResponse === undefined || aiResponse === 'accept' || aiResponse === 'decline' || aiResponse === 'counter';
    if (!validAiResponse) return null;

    const newProposalId = data.newProposalId;
    if (newProposalId !== undefined && typeof newProposalId !== 'string') return null;

    return {
        ok: true,
        aiResponse,
        newProposalId,
        counterProposal: data.counterProposal as Proposal | undefined
    };
}

export async function sendProposal(params: SendProposalParams): Promise<SendProposalResponse> {
    const body = {
        action: 'create',
        playerId: params.playerId,
        proposal: {
            toPlayerId: params.toPlayerId,
            fromCompanyId: params.fromCompanyId,
            type: params.type,
            terms: params.terms
        }
    };
    const { response, data } = await proposalFetch(params.gameId, body);
    if (!response.ok) {
        return { ok: false, error: parseProposalError(data) };
    }
    const parsed = parseSendProposalSuccess(data);
    if (!parsed) return { ok: false, error: 'Invalid proposal response payload' };
    return parsed;
}

export async function respondToProposal(
    params: RespondToProposalParams
): Promise<{ ok: true } | { ok: false; error: string }> {
    const responseBody = {
        proposalId: params.proposalId,
        response: params.response,
        ...(params.counterTerms && Object.keys(params.counterTerms).length > 0
            ? { counterTerms: params.counterTerms }
            : {})
    };
    const body = {
        action: 'respond',
        playerId: params.playerId,
        response: responseBody
    };
    const { response, data } = await proposalFetch(params.gameId, body);
    if (!response.ok) {
        return { ok: false, error: parseProposalError(data) };
    }
    return { ok: true };
}
