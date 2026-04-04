import type { GameState } from '../types';
import type { PendingPolicyQuestion, PolicyVote } from '../types/policy';
import { deserializePolicyVotes } from '../state/macroPolicyDeserializer';
import { getActiveHumanPlayerIds } from './policyQueue';
import { calculateEffectiveProbability } from './lobbyProbability';

/** Committed votes from a pending question, excluding one player (for hypothetical if-you-vote previews). */
export function committedVotesExceptPlayer(pq: PendingPolicyQuestion, playerId: string): Map<string, PolicyVote> {
    const m = deserializePolicyVotes(pq.votes);
    const out = new Map(m);
    out.delete(playerId);
    return out;
}

/**
 * Effective P(yes) for an arbitrary vote map, using the same active-player count as resolution.
 */
export function getForecastProbabilityForVotes(
    state: GameState,
    baseProbability: number,
    votes: Map<string, PolicyVote>,
    allHumanPlayerIds: Set<string>
): number {
    const active = getActiveHumanPlayerIds(state, allHumanPlayerIds);
    const numPlayers = Math.max(1, active.size);
    return calculateEffectiveProbability(baseProbability, votes, numPlayers);
}

export interface PolicyForecastMeterState {
    forecast: number;
    baseProbability: number;
    activeVoterCount: number;
    submittedActiveVoteCount: number;
}

function meterStateCore(
    state: GameState,
    pq: PendingPolicyQuestion,
    allHumanPlayerIds: Set<string>
): PolicyForecastMeterState {
    const votesMap = deserializePolicyVotes(pq.votes);
    const active = getActiveHumanPlayerIds(state, allHumanPlayerIds);
    const numPlayers = Math.max(1, active.size);
    const forecast = calculateEffectiveProbability(pq.question.baseProbability, votesMap, numPlayers);
    let submittedActiveVoteCount = 0;
    for (const id of votesMap.keys()) {
        if (active.has(id)) submittedActiveVoteCount++;
    }
    return {
        forecast,
        baseProbability: pq.question.baseProbability,
        activeVoterCount: active.size,
        submittedActiveVoteCount
    };
}

/**
 * Effective yes-probability the server will use at resolution, from current committed votes.
 * Matches resolveOneQuestion: active human count × same lobby formula.
 */
export function getPendingQuestionForecastProbability(
    state: GameState,
    pq: PendingPolicyQuestion,
    allHumanPlayerIds: Set<string>
): number {
    return meterStateCore(state, pq, allHumanPlayerIds).forecast;
}

/** Forecast plus counts for UI (submitted votes among active policy voters). */
export function getPolicyForecastMeterState(
    state: GameState,
    pq: PendingPolicyQuestion,
    allHumanPlayerIds: Set<string>
): PolicyForecastMeterState {
    return meterStateCore(state, pq, allHumanPlayerIds);
}
