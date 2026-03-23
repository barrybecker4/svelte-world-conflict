import type { PendingPolicyQuestion } from '$lib/game/types';

/** Server string from `recordPolicyVote` in policyQueue.ts — keep in sync. */
export const STALE_POLICY_VOTE_ERROR = 'Policy question not found or already resolved';

export function isPolicyAlreadyResolvedError(msg: string): boolean {
    return msg === STALE_POLICY_VOTE_ERROR;
}

export interface PolicyVoteParseResult {
    kind: 'success' | 'already_voted' | 'not_found_resolved' | 'error';
    message?: string;
    gameState?: import('$lib/game/types').GameStateData;
    lastUpdateAt?: number;
}

function hasPlayerVote(question: PendingPolicyQuestion, playerId: string): boolean {
    const votes = question.votes;
    if (votes instanceof Map) return votes.has(playerId);
    return playerId in (votes ?? {});
}

export function parsePolicyVoteResponse(
    response: Response,
    jsonPayload: {
        error?: string;
        gameState?: import('$lib/game/types').GameStateData;
        lastUpdateAt?: number;
    }
): PolicyVoteParseResult {
    const msg = jsonPayload.error ?? '';
    const lastUpdateAt =
        typeof jsonPayload.lastUpdateAt === 'number' ? jsonPayload.lastUpdateAt : undefined;
    if (response.ok) {
        return {
            kind: 'success',
            gameState: jsonPayload.gameState,
            lastUpdateAt
        };
    }
    const alreadyVoted = msg === 'You have already voted on this question';
    if (alreadyVoted) {
        return { kind: 'already_voted' };
    }
    if (isPolicyAlreadyResolvedError(msg)) {
        return { kind: 'not_found_resolved' };
    }
    return { kind: 'error', message: msg || 'Failed to submit vote' };
}

export function getNextUnvotedPolicyQuestion(
    pending: PendingPolicyQuestion[] | undefined,
    playerId: string | null,
    companyStatus: 'active' | 'bankrupt' | 'acquired' | null | undefined
): PendingPolicyQuestion | null {
    if (!pending?.length || !playerId || companyStatus !== 'active') return null;
    for (const pq of pending) {
        if (pq.resolved) continue;
        if (hasPlayerVote(pq, playerId)) continue;
        return pq;
    }
    return null;
}
