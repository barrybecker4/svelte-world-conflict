import { v4 as uuidv4 } from 'uuid';
import type { Proposal, ProposalType, ProposalTerms, GameState } from '../types';
import { addDays } from '../utils/dateUtils';
import { DEAL_RESPOND_TIMEOUT_MS, PROPOSAL_EXPIRATION_DAYS } from '../constants/gameConstants';

export function createProposal(
    fromCompanyId: string,
    toCompanyId: string,
    type: ProposalType,
    terms: ProposalTerms,
    gameState: GameState,
    nowMs: number = Date.now()
): Proposal {
    const proposal: Proposal = {
        id: uuidv4(),
        fromCompanyId,
        toCompanyId,
        type,
        terms,
        status: 'pending',
        createdAt: new Date(gameState.currentDate),
        expiresAt: addDays(new Date(gameState.currentDate), PROPOSAL_EXPIRATION_DAYS),
        respondDeadlineAt: nowMs + DEAL_RESPOND_TIMEOUT_MS
    };

    gameState.proposals.set(proposal.id, proposal);
    return proposal;
}
