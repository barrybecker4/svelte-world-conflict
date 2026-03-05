import type { PendingPolicyQuestion } from '$lib/game/types';

export function isPolicyAlreadyResolvedError(msg: string): boolean {
    return msg.includes('already resolved') || msg.includes('not found or already resolved');
}

export interface PolicyVoteParseResult {
    kind: 'success' | 'already_voted' | 'not_found_resolved' | 'error';
    message?: string;
    gameState?: import('$lib/game/types').GameStateData;
}

export function parsePolicyVoteResponse(
    response: Response,
    jsonPayload: { error?: string; gameState?: import('$lib/game/types').GameStateData }
): PolicyVoteParseResult {
    const msg = jsonPayload.error ?? '';
    if (response.ok) {
        return {
            kind: 'success',
            gameState: jsonPayload.gameState
        };
    }
    const alreadyVoted = msg === 'You have already voted on this question';
    const notFoundOrResolved =
        response.status === 404 && isPolicyAlreadyResolvedError(msg);
    if (alreadyVoted) {
        return { kind: 'already_voted' };
    }
    if (notFoundOrResolved) {
        return { kind: 'not_found_resolved' };
    }
    return { kind: 'error', message: msg || 'Failed to submit vote' };
}

export function getNextUnvotedPolicyQuestion(
    pending: PendingPolicyQuestion[] | undefined,
    playerId: string | null,
    companyStatus: 'active' | 'bankrupt' | 'acquired' | null | undefined,
    policyQuestionsWeVotedOn: Set<string>
): PendingPolicyQuestion | null {
    if (!pending?.length || !playerId || companyStatus !== 'active') return null;
    for (const pq of pending) {
        if (pq.resolved) continue;
        if (policyQuestionsWeVotedOn.has(pq.question.id)) continue;
        return pq;
    }
    return null;
}
