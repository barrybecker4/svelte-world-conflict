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

/**
 * Expire pending proposals whose wall-clock respond deadline has passed.
 * Runs on every real-time tick *before* pause is computed so a dismissed deal
 * cannot freeze the world indefinitely.
 * @returns true if any proposal was expired
 */
export function expireProposalsByRespondDeadline(gameState: GameState, nowMs: number): boolean {
    let expired = false;
    for (const [, proposal] of gameState.proposals) {
        if (proposal.status !== 'pending') continue;
        if (proposal.respondDeadlineAt == null) continue;
        if (nowMs >= proposal.respondDeadlineAt) {
            proposal.status = 'expired';
            expired = true;
        }
    }
    return expired;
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
