import { readResponseJsonLoose } from '#lib/client/http/readResponseJson.js';
import { isRecord } from '#lib/utils/apiResponse.js';
import type { AcquisitionImpactReport, Proposal, ProposalTerms, ProposalType } from '#lib/game/types.js';
import { isAcquisitionImpactReport } from '#lib/client/acquisitionImpactFromEventLog.js';

const PROPOSAL_TYPE_SET = new Set<ProposalType>([
    'acquisition',
    'stake_purchase',
    'alliance',
    'trade',
    'patent_license',
    'cross_license',
    'business_unit_sale'
]);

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
    acquisitionImpact?: AcquisitionImpactReport;
    playerDealEventId?: string;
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
    data: unknown | null;
}

async function proposalFetch(gameId: string, body: object): Promise<ProposalFetchResult> {
    const url = `/api/game/${gameId}/proposal`;
    const options = {
        method: 'POST' as const,
        headers: { 'Content-Type': 'application/json' as const },
        body: JSON.stringify(body)
    };
    const response = await fetch(url, options);
    const data = await readResponseJsonLoose(response);
    return { response, data };
}

function jsonFailureMessage(response: Response, context: string): string {
    if (!response.ok) {
        return `${context} (${response.status})`;
    }
    return `Invalid JSON from ${context}`;
}

function parseProposalError(data: unknown): string {
    if (!isRecord(data)) return 'Failed to send proposal';
    if (typeof data.error !== 'string') return 'Failed to send proposal';
    return data.error;
}

function isProposalPayload(value: unknown): value is Proposal {
    if (!isRecord(value)) return false;
    if (typeof value.id !== 'string' || value.id.length === 0) return false;
    if (typeof value.fromCompanyId !== 'string') return false;
    if (typeof value.toCompanyId !== 'string') return false;
    if (typeof value.type !== 'string' || !PROPOSAL_TYPE_SET.has(value.type as ProposalType)) return false;
    if (!isRecord(value.terms)) return false;
    if (
        value.status !== 'pending' &&
        value.status !== 'accepted' &&
        value.status !== 'declined' &&
        value.status !== 'countered' &&
        value.status !== 'expired'
    ) {
        return false;
    }
    const createdOk = typeof value.createdAt === 'string' || typeof value.createdAt === 'number';
    const expiresOk = typeof value.expiresAt === 'string' || typeof value.expiresAt === 'number';
    return createdOk && expiresOk;
}

function parseSendProposalSuccess(data: unknown): SendProposalResult | null {
    if (!isRecord(data)) return null;
    if (typeof data.error === 'string' && data.error.length > 0) return null;

    const aiResponse = data.aiResponse;
    const validAiResponse =
        aiResponse === undefined || aiResponse === 'accept' || aiResponse === 'decline' || aiResponse === 'counter';
    if (!validAiResponse) return null;

    const newProposalId = data.newProposalId;
    if (newProposalId !== undefined && typeof newProposalId !== 'string') return null;

    let counterProposal: Proposal | undefined;
    if (data.counterProposal !== undefined) {
        if (!isProposalPayload(data.counterProposal)) return null;
        counterProposal = data.counterProposal;
    }

    let acquisitionImpact: AcquisitionImpactReport | undefined;
    if (data.acquisitionImpact !== undefined) {
        if (!isAcquisitionImpactReport(data.acquisitionImpact)) return null;
        acquisitionImpact = data.acquisitionImpact;
    }

    let playerDealEventId: string | undefined;
    if (data.playerDealEventId !== undefined) {
        if (typeof data.playerDealEventId !== 'string' || data.playerDealEventId.length === 0) return null;
        playerDealEventId = data.playerDealEventId;
    }

    return {
        ok: true,
        aiResponse,
        newProposalId,
        counterProposal,
        acquisitionImpact,
        playerDealEventId
    };
}

function isRespondToProposalSuccess(data: unknown): boolean {
    if (!isRecord(data)) return false;
    if (data.success !== true) return false;
    if (data.newProposalId !== undefined && typeof data.newProposalId !== 'string') return false;
    return true;
}

function buildCreateProposalBody(params: SendProposalParams): object {
    return {
        action: 'create',
        playerId: params.playerId,
        proposal: {
            toPlayerId: params.toPlayerId,
            fromCompanyId: params.fromCompanyId,
            type: params.type,
            terms: params.terms
        }
    };
}

function buildRespondToProposalBody(params: RespondToProposalParams): object {
    const responseBody = {
        proposalId: params.proposalId,
        response: params.response,
        ...(params.counterTerms && Object.keys(params.counterTerms).length > 0
            ? { counterTerms: params.counterTerms }
            : {})
    };
    return {
        action: 'respond',
        playerId: params.playerId,
        response: responseBody
    };
}

export async function sendProposal(params: SendProposalParams): Promise<SendProposalResponse> {
    const body = buildCreateProposalBody(params);
    const { response, data } = await proposalFetch(params.gameId, body);
    if (data === null) {
        return { ok: false, error: jsonFailureMessage(response, 'proposal request') };
    }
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
    const body = buildRespondToProposalBody(params);
    const { response, data } = await proposalFetch(params.gameId, body);
    if (data === null) {
        return { ok: false, error: jsonFailureMessage(response, 'proposal respond') };
    }
    if (!response.ok) {
        return { ok: false, error: parseProposalError(data) };
    }
    if (!isRespondToProposalSuccess(data)) {
        return { ok: false, error: 'Invalid proposal response payload' };
    }
    return { ok: true };
}
