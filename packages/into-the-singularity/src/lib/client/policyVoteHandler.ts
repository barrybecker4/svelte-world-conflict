import type { PendingPolicyQuestion, PlayerRecord } from '$lib/game/types';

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
    players?: PlayerRecord[];
}

function hasPlayerVote(question: PendingPolicyQuestion, playerId: string): boolean {
    const votes = question.votes;
    if (votes instanceof Map) return votes.has(playerId);
    return playerId in (votes ?? {});
}

function questionIdHasRecordedDecision(
    policyDecisions: Map<string, unknown> | Record<string, unknown> | null | undefined,
    questionId: string
): boolean {
    if (!policyDecisions) return false;
    if (policyDecisions instanceof Map) return policyDecisions.has(questionId);
    return typeof policyDecisions === 'object' && questionId in policyDecisions;
}

export function parsePolicyVoteResponse(
    response: Response,
    jsonPayload: {
        error?: string;
        gameState?: import('$lib/game/types').GameStateData;
        lastUpdateAt?: number;
        players?: PlayerRecord[];
    }
): PolicyVoteParseResult {
    const msg = jsonPayload.error ?? '';
    const lastUpdateAt = typeof jsonPayload.lastUpdateAt === 'number' ? jsonPayload.lastUpdateAt : undefined;
    const players = Array.isArray(jsonPayload.players) ? jsonPayload.players : undefined;
    if (response.ok) {
        return {
            kind: 'success',
            gameState: jsonPayload.gameState,
            lastUpdateAt,
            players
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
    companyStatus: 'active' | 'bankrupt' | 'acquired' | null | undefined,
    policyDecisions?: Map<string, unknown> | Record<string, unknown> | null
): PendingPolicyQuestion | null {
    if (!pending?.length || !playerId || companyStatus !== 'active') return null;
    for (const pq of pending) {
        if (pq.resolved) continue;
        const qid = pq.question?.id;
        if (qid != null && questionIdHasRecordedDecision(policyDecisions, qid)) continue;
        if (hasPlayerVote(pq, playerId)) continue;
        return pq;
    }
    return null;
}
