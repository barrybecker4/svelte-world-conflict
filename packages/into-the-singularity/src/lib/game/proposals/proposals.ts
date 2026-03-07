import { v4 as uuidv4 } from 'uuid';
import type { Proposal, ProposalType, ProposalTerms, GameState } from '../types';
import { addDays } from '../utils/dateUtils';
import { executeProposal } from './proposalExecution';
import { PROPOSAL_EXPIRATION_DAYS, PROPOSAL_PRUNE_DAYS } from '../constants/gameConstants';
import { DealValidator } from './DealValidator';
import { findCompanyIdByFounderId } from './proposalUtils';
import { appendEvent } from '../utils/eventLogUtils';
import { PROPOSAL_TYPE_LABELS } from '../constants/dealConstants';

export function createProposal(
    fromCompanyId: string,
    toCompanyId: string,
    type: ProposalType,
    terms: ProposalTerms,
    gameState: GameState
): Proposal {
    const proposal: Proposal = {
        id: uuidv4(),
        fromCompanyId,
        toCompanyId,
        type,
        terms,
        status: 'pending',
        createdAt: new Date(gameState.currentDate),
        expiresAt: addDays(new Date(gameState.currentDate), PROPOSAL_EXPIRATION_DAYS)
    };

    gameState.proposals.set(proposal.id, proposal);
    return proposal;
}

type RespondResult = { success: boolean; error?: string; newProposalId?: string };

function getProposalOrFail(
    proposalId: string,
    gameState: GameState
): { proposal: Proposal } | { error: string } {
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
    return null;
}

function getDealDescription(
    type: ProposalType,
    fromCompanyName: string,
    toCompanyName: string
): string {
    switch (type) {
        case 'acquisition':
            return `${fromCompanyName} acquired ${toCompanyName}.`;
        case 'stake_purchase':
            return `${fromCompanyName} purchased a stake in ${toCompanyName}.`;
        case 'alliance':
            return `${fromCompanyName} and ${toCompanyName} formed an alliance.`;
        case 'trade':
            return `${fromCompanyName} and ${toCompanyName} completed a trade.`;
        case 'patent_license':
            return `${fromCompanyName} licensed patents to ${toCompanyName}.`;
        case 'cross_license':
            return `${fromCompanyName} and ${toCompanyName} agreed to a cross-license.`;
        case 'business_unit_sale':
            return `${fromCompanyName} sold a business unit to ${toCompanyName}.`;
        default:
            return `${fromCompanyName} and ${toCompanyName} completed a deal.`;
    }
}

function handleAccept(proposal: Proposal, gameState: GameState): RespondResult {
    const validationError = DealValidator.validateProposalForAcceptance(gameState, proposal);
    if (validationError) return { success: false, error: validationError };
    proposal.status = 'accepted';
    executeProposal(proposal, gameState);
    const fromCompany = gameState.companies.get(proposal.fromCompanyId);
    const toCompany = gameState.companies.get(proposal.toCompanyId);
    const fromName = fromCompany?.name ?? 'Unknown';
    const toName = toCompany?.name ?? 'Unknown';
    const title = PROPOSAL_TYPE_LABELS[proposal.type];
    const description = getDealDescription(proposal.type, fromName, toName);
    if (!gameState.eventLog) gameState.eventLog = [];
    const timestamp =
        gameState.currentDate instanceof Date
            ? gameState.currentDate
            : new Date(gameState.currentDate as string);
    appendEvent(gameState, {
        id: uuidv4(),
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
            fromCompanyName: fromName,
            toCompanyName: toName
        }
    });
    return { success: true };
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
    if (response === 'counter' && counterTerms) return handleCounter(proposal, counterTerms, gameState);
    return { success: false, error: 'Invalid response' };
}

export function hasPendingProposalsInvolvingHumans(
    gameState: GameState,
    players: { playerId: string; companyId?: string; isAI: boolean }[]
): boolean {
    const humanCompanyIds = new Set<string>();
    const companies = gameState.companies;
    for (const p of players) {
        if (p.isAI) continue;
        const cid = p.companyId ?? findCompanyIdByFounderId(companies, p.playerId);
        if (cid) humanCompanyIds.add(cid);
    }
    if (humanCompanyIds.size === 0) return false;

    const proposals = gameState.proposals;
    if (!proposals || proposals.size === 0) return false;

    for (const p of proposals.values()) {
        if (p.status !== 'pending') continue;
        if (humanCompanyIds.has(p.fromCompanyId) || humanCompanyIds.has(p.toCompanyId)) {
            return true;
        }
    }
    return false;
}

const RESOLVED_STATUSES = new Set(['accepted', 'declined', 'expired', 'countered']);

export function cleanupExpiredProposals(gameState: GameState): void {
    const now = new Date(gameState.currentDate);
    for (const [, proposal] of gameState.proposals) {
        if (proposal.status === 'pending' && now > proposal.expiresAt) {
            proposal.status = 'expired';
        }
    }
}

export function pruneOldProposals(gameState: GameState): void {
    const now = new Date(gameState.currentDate);
    const cutoff = addDays(now, -PROPOSAL_PRUNE_DAYS);
    for (const [id, proposal] of gameState.proposals) {
        if (RESOLVED_STATUSES.has(proposal.status)) {
            const created = proposal.createdAt instanceof Date ? proposal.createdAt : new Date(proposal.createdAt);
            if (created < cutoff) {
                gameState.proposals.delete(id);
            }
        }
    }
}
