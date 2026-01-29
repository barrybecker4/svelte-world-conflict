/**
 * Proposal and negotiation system
 */

import { v4 as uuidv4 } from 'uuid';
import type { Proposal, ProposalType, ProposalTerms, GameState } from '../types';
import { addDays } from '../utils/dateUtils';
import { executeProposal } from './proposalExecution';
import { PROPOSAL_EXPIRATION_DAYS } from '../constants/gameConstants';
import { DealValidator } from './DealValidator';

/**
 * Create a new proposal
 */
export function createProposal(
    fromPlayerId: string,
    toPlayerId: string,
    type: ProposalType,
    terms: ProposalTerms,
    gameState: GameState
): Proposal {
    const proposal: Proposal = {
        id: uuidv4(),
        fromPlayerId,
        toPlayerId,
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

    // Check if expired
    if (new Date() > proposal.expiresAt) {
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
    } else if (response === 'decline') {
        proposal.status = 'declined';
        return { success: true };
    } else if (response === 'counter' && counterTerms) {
        const validationError = DealValidator.validateProposal(
            gameState,
            proposal.toPlayerId,
            proposal.fromPlayerId,
            proposal.type,
            counterTerms
        );
        if (validationError) {
            return { success: false, error: validationError };
        }
        proposal.status = 'countered';
        // Create a counter-proposal
        const counterProposal = createProposal(
            proposal.toPlayerId,
            proposal.fromPlayerId,
            proposal.type,
            counterTerms,
            gameState
        );
        return { success: true, newProposalId: counterProposal.id };
    }

    return { success: false, error: 'Invalid response' };
}

/**
 * Clean up expired proposals
 */
export function cleanupExpiredProposals(gameState: GameState): void {
    const now = new Date(gameState.currentDate);
    for (const [id, proposal] of gameState.proposals) {
        if (proposal.status === 'pending' && now > proposal.expiresAt) {
            proposal.status = 'expired';
        }
    }
}
