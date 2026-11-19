import type { PendingPolicyQuestion, PolicyDecision } from '#lib/game/types.js';
import { objectToMap, deserializeDate } from '#lib/game/utils/serializationUtils.js';

export interface MacroPolicyState {
    policyDecisions: Map<string, PolicyDecision>;
    pendingPolicyQuestions: PendingPolicyQuestion[];
    bootVotes: Set<string>;
}

export function deserializePolicyVotes(rawVotes: unknown): Map<string, { vote: 'yes' | 'no'; lobbyDollars: number }> {
    if (rawVotes instanceof Map) {
        return rawVotes as Map<string, { vote: 'yes' | 'no'; lobbyDollars: number }>;
    }
    if (rawVotes && typeof rawVotes === 'object') {
        return objectToMap(rawVotes as Record<string, { vote: 'yes' | 'no'; lobbyDollars: number }>);
    }
    return new Map();
}

function deserializeOnePendingPolicyQuestion(raw: Record<string, unknown>): PendingPolicyQuestion {
    const votes = deserializePolicyVotes(raw.votes);
    const deadline = deserializeDate(raw.deadline as string | Date);
    const voteDeadlineAt = typeof raw.voteDeadlineAt === 'number' ? raw.voteDeadlineAt : undefined;
    return { ...raw, votes, deadline, voteDeadlineAt } as PendingPolicyQuestion;
}

function deserializePolicyDecisionsMap(raw: unknown): Map<string, PolicyDecision> {
    if (raw instanceof Map) {
        return new Map(raw as Map<string, PolicyDecision>);
    }
    if (raw && typeof raw === 'object') {
        return objectToMap<string, PolicyDecision>(raw as Record<string, PolicyDecision>);
    }
    return new Map<string, PolicyDecision>();
}

export function deserializeMacroPolicyState(raw: Record<string, unknown>): MacroPolicyState {
    const policyDecisions = deserializePolicyDecisionsMap(raw.policyDecisions);

    const pendingPolicyQuestions = Array.isArray(raw.pendingPolicyQuestions)
        ? (raw.pendingPolicyQuestions as Array<Record<string, unknown>>).map(deserializeOnePendingPolicyQuestion)
        : [];

    if (Array.isArray(raw.bootVotes)) {
        return {
            policyDecisions,
            pendingPolicyQuestions,
            bootVotes: new Set(raw.bootVotes as string[])
        };
    }
    if (raw.bootVotes instanceof Set) {
        return {
            policyDecisions,
            pendingPolicyQuestions,
            bootVotes: raw.bootVotes
        };
    }
    return {
        policyDecisions,
        pendingPolicyQuestions,
        bootVotes: new Set<string>()
    };
}
