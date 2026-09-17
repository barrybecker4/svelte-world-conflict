import { v4 as uuidv4 } from 'uuid';
import type { Proposal, ProposalType, ProposalTerms, GameState, AcquisitionImpactReport } from '../types';
import { executeProposal } from './proposalExecution';
import { DealValidator } from './DealValidator';
import { appendEvent } from '../utils/eventLogUtils';
import { PROPOSAL_TYPE_LABELS } from '../constants/dealConstants';
import { createProposal } from './proposalCreate';

export type ProposalRespondResult = {
    success: boolean;
    error?: string;
    newProposalId?: string;
    acquisitionImpact?: AcquisitionImpactReport;
    playerDealEventId?: string;
};

type RespondResult = ProposalRespondResult;

const DEAL_DESCRIPTION_BY_TYPE: Record<ProposalType, (from: string, to: string) => string> = {
    acquisition: (from, to) => `${from} acquired ${to}.`,
    stake_purchase: (from, to) => `${from} purchased a stake in ${to}.`,
    alliance: (from, to) => `${from} and ${to} formed an alliance.`,
    trade: (from, to) => `${from} and ${to} completed a trade.`,
    patent_license: (from, to) => `${from} licensed patents to ${to}.`,
    cross_license: (from, to) => `${from} and ${to} agreed to a cross-license.`,
    business_unit_sale: (from, to) => `${from} sold a business unit to ${to}.`
};

function getProposalOrFail(proposalId: string, gameState: GameState): { proposal: Proposal } | { error: string } {
    const proposal = gameState.proposals.get(proposalId);
    if (!proposal) return { error: 'Proposal not found' };
    return { proposal };
}

function checkProposalPendingAndNotExpired(proposal: Proposal, gameState: GameState): string | null {
    if (proposal.status !== 'pending') return 'Proposal is no longer pending';
    const now = new Date(gameState.currentDate);
    if (now > proposal.expiresAt) {
        proposal.status = 'expired';
        return 'Proposal has expired';
    }
    if (proposal.respondDeadlineAt != null && Date.now() >= proposal.respondDeadlineAt) {
        proposal.status = 'expired';
        return 'Proposal has expired';
    }
    return null;
}

function appendPlayerDealEvent(
    gameState: GameState,
    proposal: Proposal,
    fromCompanyName: string,
    toCompanyName: string,
    acquisitionImpact?: AcquisitionImpactReport
): string {
    const title = PROPOSAL_TYPE_LABELS[proposal.type];
    const description = DEAL_DESCRIPTION_BY_TYPE[proposal.type](fromCompanyName, toCompanyName);
    if (!gameState.eventLog) gameState.eventLog = [];
    const timestamp =
        gameState.currentDate instanceof Date ? gameState.currentDate : new Date(gameState.currentDate as string);
    const id = uuidv4();
    appendEvent(gameState, {
        id,
        type: 'player_deal',
        timestamp,
        title,
        description,
        severity: 2,
        isGood: false,
        data: {
            dealType: proposal.type,
            fromCompanyId: proposal.fromCompanyId,
            toCompanyId: proposal.toCompanyId,
            fromCompanyName,
            toCompanyName,
            ...(acquisitionImpact ? { acquisitionImpact } : {})
        }
    });
    return id;
}

function handleAccept(proposal: Proposal, gameState: GameState): RespondResult {
    const validationError = DealValidator.validateProposalForAcceptance(gameState, proposal);
    if (validationError) return { success: false, error: validationError };
    proposal.status = 'accepted';
    const acquisitionImpact = executeProposal(proposal, gameState);
    const fromCompany = gameState.companies.get(proposal.fromCompanyId);
    const toCompany = gameState.companies.get(proposal.toCompanyId);
    const fromName = fromCompany?.name ?? 'Unknown';
    const toName = toCompany?.name ?? 'Unknown';
    const playerDealEventId = appendPlayerDealEvent(gameState, proposal, fromName, toName, acquisitionImpact);
    return {
        success: true,
        acquisitionImpact,
        playerDealEventId
    };
}

function handleDecline(proposal: Proposal): RespondResult {
    proposal.status = 'declined';
    return { success: true };
}

function handleCounter(proposal: Proposal, counterTerms: ProposalTerms, gameState: GameState): RespondResult {
    const validationError = DealValidator.validateProposal(
        gameState,
        proposal.toCompanyId,
        proposal.fromCompanyId,
        proposal.type,
        counterTerms
    );
    if (validationError) return { success: false, error: validationError };
    proposal.status = 'countered';
    const counterProposal = createProposal(
        proposal.toCompanyId,
        proposal.fromCompanyId,
        proposal.type,
        counterTerms,
        gameState
    );
    return { success: true, newProposalId: counterProposal.id };
}

export function respondToProposal(
    proposalId: string,
    response: 'accept' | 'decline' | 'counter',
    gameState: GameState,
    counterTerms?: ProposalTerms
): RespondResult {
    const lookup = getProposalOrFail(proposalId, gameState);
    if ('error' in lookup) return { success: false, error: lookup.error };
    const proposal = lookup.proposal;
    const expiredError = checkProposalPendingAndNotExpired(proposal, gameState);
    if (expiredError) return { success: false, error: expiredError };
    if (response === 'accept') return handleAccept(proposal, gameState);
    if (response === 'decline') return handleDecline(proposal);
    if (response === 'counter') {
        if (!counterTerms) return { success: false, error: 'Counter offer requires terms' };
        return handleCounter(proposal, counterTerms, gameState);
    }
    return { success: false, error: 'Invalid response' };
}
