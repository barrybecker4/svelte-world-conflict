import type { GameState, PendingPolicyQuestion } from '$lib/game/types';
import { objectToMap } from '$lib/game/utils/serializationUtils';

type PolicyVoteEntry = { vote: 'yes' | 'no'; lobbyDollars: number };

function getPlayerVote(pq: PendingPolicyQuestion, playerId: string): PolicyVoteEntry | undefined {
    const votes = pq.votes;
    if (votes instanceof Map) return votes.get(playerId);
    if (votes && typeof votes === 'object') {
        return (votes as Record<string, PolicyVoteEntry>)[playerId];
    }
    return undefined;
}

function ensureVotesMap(pq: PendingPolicyQuestion): Map<string, PolicyVoteEntry> {
    if (pq.votes instanceof Map) return pq.votes;
    pq.votes = objectToMap((pq.votes ?? {}) as Record<string, PolicyVoteEntry>);
    return pq.votes;
}

function questionHasPolicyDecision(
    macro: GameState['macro'] | null | undefined,
    questionId: string
): boolean {
    if (!macro) return false;
    const decisions = macro.policyDecisions;
    if (!decisions) return false;
    if (decisions instanceof Map) return decisions.has(questionId);
    return typeof decisions === 'object' && questionId in decisions;
}

/**
 * Incoming snapshots can be newer by `lastUpdateAt` but still omit this player's vote (race:
 * tick/DO save vs policy_vote). Copy vote from the current store and strip rows already in
 * `policyDecisions` (current or incoming snapshot) so the UI does not ask to vote again.
 */
export function mergePendingPolicyVotesFromCurrent(
    current: GameState | null,
    incoming: GameState,
    effectivePlayerId: string | null
): void {
    if (!incoming.macro || !effectivePlayerId) return;
    const incomingList = incoming.macro.pendingPolicyQuestions;
    if (!incomingList?.length) return;

    for (const iq of incomingList) {
        if (iq.resolved) continue;

        if (
            questionHasPolicyDecision(current?.macro ?? null, iq.question.id) ||
            questionHasPolicyDecision(incoming.macro, iq.question.id)
        ) {
            iq.resolved = true;
            continue;
        }

        if (!current?.macro) continue;

        const cq = current.macro.pendingPolicyQuestions?.find(
            (p) => p.question.id === iq.question.id && !p.resolved
        );
        if (!cq) continue;
        const mine = getPlayerVote(cq, effectivePlayerId);
        if (!mine) continue;
        if (getPlayerVote(iq, effectivePlayerId)) continue;
        const map = ensureVotesMap(iq);
        map.set(effectivePlayerId, mine);
    }

    incoming.macro.pendingPolicyQuestions = incomingList.filter((q) => !q.resolved);
}
