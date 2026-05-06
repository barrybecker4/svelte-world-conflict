/**
 * Shape helpers for policy structures that may arrive as either Map or plain Record
 * after deserialization. Centralizes vote presence / decision presence checks so
 * UI and merge code do not repeat `instanceof Map` branches.
 */

import type { PendingPolicyQuestion, PolicyDecision, PolicyVote } from '../types/policy';
import { getById, hasId, type MapOrRecord } from './mapOrRecord';
import { objectToMap } from './serializationUtils';

export type PolicyVotes = MapOrRecord<PolicyVote>;
/**
 * Loose alias: callers (UI, tests) frequently pass partial decision shapes; we only need to
 * answer "does this questionId have a recorded decision?", which is purely structural.
 */
export type PolicyDecisions =
    | Map<string, unknown>
    | Record<string, unknown>
    | MapOrRecord<PolicyDecision>
    | null
    | undefined;

export function hasPlayerPolicyVote(question: PendingPolicyQuestion, playerId: string | null): boolean {
    if (!playerId) return false;
    return hasId(question.votes as PolicyVotes, playerId);
}

export function getPlayerPolicyVote(
    question: PendingPolicyQuestion,
    playerId: string | null
): PolicyVote | undefined {
    if (!playerId) return undefined;
    return getById(question.votes as PolicyVotes, playerId);
}

/** Pending row is stale if a decision was already recorded (list can lag behind the decisions map). */
export function questionIdHasRecordedDecision(decisions: PolicyDecisions, questionId: string): boolean {
    return hasId(decisions as MapOrRecord<unknown> | null | undefined, questionId);
}

/**
 * Ensure `pq.votes` is a Map, converting a plain Record in place if necessary.
 * Returns the (now guaranteed) Map for callers that want to chain `.set(...)`.
 */
export function ensureVotesMap(pq: PendingPolicyQuestion): Map<string, PolicyVote> {
    if (pq.votes instanceof Map) return pq.votes;
    pq.votes = objectToMap((pq.votes ?? {}) as Record<string, PolicyVote>);
    return pq.votes;
}
