/**
 * Proposal and negotiation system
 */

import { v4 as uuidv4 } from 'uuid';
import type { Proposal, ProposalType, ProposalTerms, GameState } from '../types';
import { addDays } from '../utils/dateUtils';
import { executeProposal } from './proposalExecution';
import { PROPOSAL_EXPIRATION_DAYS, PROPOSAL_PRUNE_DAYS } from '../constants/gameConstants';
import { DealValidator } from './DealValidator';

/**
 * Create a new proposal
 */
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

/**
 * Respond to a proposal
 */
export function respondToProposal(
    proposalId: string,
    response: 'accept' | 'decline' | 'counter',
    gameState: GameState,
    counterTerms?: ProposalTerms
): { success: boolean; error?: string; newProposalId?: string } {
    const proposal = gameState.proposals.get(proposalId);
    if (!proposal) {
        return { success: false, error: 'Proposal not found' };
    }

    if (proposal.status !== 'pending') {
        return { success: false, error: 'Proposal is no longer pending' };
    }

    const now = new Date(gameState.currentDate);
    if (now > proposal.expiresAt) {
        proposal.status = 'expired';
        return { success: false, error: 'Proposal has expired' };
    }

    if (response === 'accept') {
        const validationError = DealValidator.validateProposalForAcceptance(gameState, proposal);
        if (validationError) {
            return { success: false, error: validationError };
        }
        proposal.status = 'accepted';
        executeProposal(proposal, gameState);
        return { success: true };
    }
    if (response === 'decline') {
        proposal.status = 'declined';
        return { success: true };
    }
    if (response === 'counter' && counterTerms) {
        const validationError = DealValidator.validateProposal(
            gameState,
            proposal.toCompanyId,
            proposal.fromCompanyId,
            proposal.type,
            counterTerms
        );
        if (validationError) {
            return { success: false, error: validationError };
        }
        proposal.status = 'countered';
        // Create a counter-proposal
        const counterProposal = createProposal(
            proposal.toCompanyId,
            proposal.fromCompanyId,
            proposal.type,
            counterTerms,
            gameState
        );
        return { success: true, newProposalId: counterProposal.id };
    }

    return { success: false, error: 'Invalid response' };
}

function findCompanyIdByFounderId(
    companies: Map<string, { founderId?: string }>,
    founderId: string
): string | undefined {
    for (const [id, c] of companies) {
        if (c.founderId === founderId) return id;
    }
    return undefined;
}

/**
 * True if there are pending proposals involving human players (from or to).
 * When true, game time should be paused so players have time to negotiate.
 */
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

/**
 * Mark pending proposals that have passed their expiry as expired.
 */
export function cleanupExpiredProposals(gameState: GameState): void {
    const now = new Date(gameState.currentDate);
    for (const [, proposal] of gameState.proposals) {
        if (proposal.status === 'pending' && now > proposal.expiresAt) {
            proposal.status = 'expired';
        }
    }
}

/**
 * Remove old resolved/expired proposals from the Map to prevent unbounded memory growth.
 * Keeps pending proposals and recently resolved ones. Called from game loop weekly.
 */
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
