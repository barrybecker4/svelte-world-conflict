import type { GameState, PendingPolicyQuestion } from '$lib/game/types';
import { objectToMap } from '$lib/game/utils/serializationUtils';

/** WebSocket/broadcast snapshots trim eventLog; policy_resolved often missing. Survives races until TTL. */
const LOCAL_POLICY_VOTE_ACK_TTL_MS = 3 * 60 * 1000;

type LocalPolicyVoteAck = { vote: 'yes' | 'no'; lobbyDollars: number; submittedAt: number };

const localPolicyVoteAcks = new Map<string, LocalPolicyVoteAck>();

function localAckKey(gameId: string, playerId: string, questionId: string): string {
    return `${gameId}\x1f${playerId}\x1f${questionId}`;
}

function pruneExpiredLocalPolicyVoteAcks(): void {
    const now = Date.now();
    for (const [k, v] of localPolicyVoteAcks) {
        if (now - v.submittedAt > LOCAL_POLICY_VOTE_ACK_TTL_MS) {
            localPolicyVoteAcks.delete(k);
        }
    }
}

/** Call when submitting policy_vote (before fetch returns). */
export function registerLocalPolicyVoteAck(
    gameId: string,
    playerId: string,
    questionId: string,
    vote: 'yes' | 'no',
    lobbyDollars: number
): void {
    pruneExpiredLocalPolicyVoteAcks();
    localPolicyVoteAcks.set(localAckKey(gameId, playerId, questionId), {
        vote,
        lobbyDollars,
        submittedAt: Date.now()
    });
}

export function clearLocalPolicyVoteAck(gameId: string, playerId: string, questionId: string): void {
    localPolicyVoteAcks.delete(localAckKey(gameId, playerId, questionId));
}

/** Clear all acks for a game (e.g. leave game / clear client state). */
export function clearLocalPolicyVoteAcksForGame(gameId: string): void {
    const prefix = `${gameId}\x1f`;
    for (const k of localPolicyVoteAcks.keys()) {
        if (k.startsWith(prefix)) {
            localPolicyVoteAcks.delete(k);
        }
    }
}

function questionIdInPolicyResolvedEventLog(state: GameState | null, questionId: string): boolean {
    const log = state?.eventLog;
    if (!log?.length) return false;
    for (let i = log.length - 1; i >= 0; i--) {
        const e = log[i];
        if (e?.type !== 'policy_resolved' || !e.data || typeof e.data !== 'object') continue;
        const qid = (e.data as { questionId?: string }).questionId;
        if (qid === questionId) return true;
    }
    return false;
}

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

function questionHasPolicyDecision(macro: GameState['macro'] | null | undefined, questionId: string): boolean {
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
 *
 * @param gameId When set, applies `registerLocalPolicyVoteAck` entries for WS/broadcast races
 *        where eventLog is trimmed and the pending row is duplicated without this player's vote.
 */
export function mergePendingPolicyVotesFromCurrent(
    current: GameState | null,
    incoming: GameState,
    effectivePlayerId: string | null,
    gameId?: string | null
): void {
    pruneExpiredLocalPolicyVoteAcks();
    if (!incoming.macro || !effectivePlayerId) return;
    let incomingList = incoming.macro.pendingPolicyQuestions;
    if (!incomingList?.length) {
        // Server sent no pending rows: authoritative (all resolved or no policy phase). Do not
        // rehydrate from current — that would resurrect stale rows after a completed policy series
        // and block time UI. Do not clear local acks here: empty can appear briefly in a race
        // before policy rows land on the next tick.
        return;
    }

    for (const iq of incomingList) {
        if (iq.resolved) continue;

        // Authoritative HTTP responses include policy_resolved before the client store; ticks can
        // also carry the event while pending rows are duplicated. Check both snapshots.
        if (
            questionIdInPolicyResolvedEventLog(current, iq.question.id) ||
            questionIdInPolicyResolvedEventLog(incoming, iq.question.id)
        ) {
            iq.resolved = true;
            if (gameId) {
                clearLocalPolicyVoteAck(gameId, effectivePlayerId, iq.question.id);
            }
            continue;
        }

        if (
            questionHasPolicyDecision(current?.macro ?? null, iq.question.id) ||
            questionHasPolicyDecision(incoming.macro, iq.question.id)
        ) {
            iq.resolved = true;
            if (gameId) {
                clearLocalPolicyVoteAck(gameId, effectivePlayerId, iq.question.id);
            }
            continue;
        }

        if (gameId) {
            const ack = localPolicyVoteAcks.get(localAckKey(gameId, effectivePlayerId, iq.question.id));
            if (ack && !getPlayerVote(iq, effectivePlayerId)) {
                ensureVotesMap(iq).set(effectivePlayerId, { vote: ack.vote, lobbyDollars: ack.lobbyDollars });
                clearLocalPolicyVoteAck(gameId, effectivePlayerId, iq.question.id);
            }
        }

        if (!current?.macro) continue;

        const cq = current.macro.pendingPolicyQuestions?.find(p => p.question.id === iq.question.id);
        if (!cq) continue;
        const mine = getPlayerVote(cq, effectivePlayerId);
        if (!mine) continue;
        if (getPlayerVote(iq, effectivePlayerId)) continue;
        const map = ensureVotesMap(iq);
        map.set(effectivePlayerId, mine);
        if (gameId) {
            clearLocalPolicyVoteAck(gameId, effectivePlayerId, iq.question.id);
        }
    }

    incoming.macro.pendingPolicyQuestions = incomingList.filter(q => !q.resolved);
}
