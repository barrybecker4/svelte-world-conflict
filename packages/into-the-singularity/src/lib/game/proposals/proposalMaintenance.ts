import type { GameState } from '../types';
import { addDays } from '../utils/dateUtils';
import { PROPOSAL_PRUNE_DAYS } from '../constants/gameConstants';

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
