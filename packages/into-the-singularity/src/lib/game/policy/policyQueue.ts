// Policy question queue and resolution logic

import { v4 as uuidv4 } from 'uuid';
import type { GameState, MacroState } from '../types';
import type { PendingPolicyQuestion, PolicyDecision } from '../types/policy';
import { getPolicyQuestionsForMilestone } from './policyQuestions';
import { calculateEffectiveProbability } from './lobbyProbability';
import { applyPolicyDecisionEffects } from './policyEffects';
import { POLICY_VOTE_TIMEOUT_MS, MAX_POLICY_DECISIONS } from '../constants/gameConstants';
import { appendEvent } from '../utils/eventLogUtils';

function hasVote(pq: PendingPolicyQuestion, playerId: string): boolean {
    if (!(pq.votes instanceof Map)) {
        throw new Error('PendingPolicyQuestion.votes must be a Map; state may not be deserialized');
    }
    return pq.votes.has(playerId);
}

function allHumansVoted(pq: PendingPolicyQuestion, humanPlayerIds: Set<string>): boolean {
    if (humanPlayerIds.size === 0) return false;
    return Array.from(humanPlayerIds).every(id => hasVote(pq, id));
}

function collectQuestionsToResolve(
    pendingPolicyQuestions: PendingPolicyQuestion[],
    humanPlayerIds: Set<string>,
    nowMs: number
): PendingPolicyQuestion[] {
    const toResolve: PendingPolicyQuestion[] = [];
    for (const pq of pendingPolicyQuestions) {
        if (pq.resolved) continue;
        const expired = pq.voteDeadlineAt != null && nowMs >= pq.voteDeadlineAt;
        if (expired || allHumansVoted(pq, humanPlayerIds)) {
            toResolve.push(pq);
        }
    }
    return toResolve;
}

function buildPolicyDecision(
    pq: PendingPolicyQuestion,
    outcome: 'yes' | 'no',
    effectiveProbability: number,
    resolvedAt: Date
): PolicyDecision {
    if (!(pq.votes instanceof Map)) {
        throw new Error('PendingPolicyQuestion.votes must be a Map; state may not be deserialized');
    }
    return {
        questionId: pq.question.id,
        outcome,
        effectiveProbability,
        resolvedAt,
        votes: Object.fromEntries(pq.votes)
    };
}

function appendPolicyResolvedEvent(
    state: GameState,
    pq: PendingPolicyQuestion,
    outcome: 'yes' | 'no',
    effectiveProbability: number
): void {
    const consequence = outcome === 'yes' ? pq.question.consequenceYes : pq.question.consequenceNo;
    const resultLabel = outcome.toUpperCase();
    const title = `${pq.question.questionText} ${resultLabel}`;
    const event = {
        id: uuidv4(),
        type: 'policy_resolved' as const,
        timestamp: new Date(state.currentDate),
        title,
        description: consequence ?? '',
        data: {
            questionId: pq.question.id,
            questionText: pq.question.questionText,
            outcome,
            effectiveProbability,
            consequence
        }
    };
    appendEvent(state, event);
}

function resolveOneQuestion(
    state: GameState,
    macro: MacroState,
    pq: PendingPolicyQuestion,
    humanPlayerIds: Set<string>
): void {
    const numPlayers = Math.max(1, humanPlayerIds.size);
    const effectiveProbability = calculateEffectiveProbability(pq.question.baseProbability, pq.votes, numPlayers);
    const roll = Math.random();
    const outcome: 'yes' | 'no' = roll < effectiveProbability ? 'yes' : 'no';

    applyPolicyDecisionEffects(macro, pq.question, outcome);

    const decision = buildPolicyDecision(pq, outcome, effectiveProbability, new Date(state.currentDate));
    macro.policyDecisions.set(pq.question.id, decision);
    pq.resolved = true;
    if (!macro.resolvedPolicyQuestionIds) {
        macro.resolvedPolicyQuestionIds = new Set();
    }
    macro.resolvedPolicyQuestionIds.add(pq.question.id);

    appendPolicyResolvedEvent(state, pq, outcome, effectiveProbability);
}

/**
 * Human players who can vote on policy (have an active company). Used so policy resolves
 * when all active humans have voted; bankrupt humans are excluded.
 * Away players are excluded so time can advance when present players have voted
 * (away players cannot vote and would otherwise block resolution until timeout).
 */
export function getActiveHumanPlayerIds(state: GameState, humanPlayerIds: Set<string>): Set<string> {
    const awayPlayerId = state.macro.awayPlayerId ?? null;
    const active = new Set<string>();
    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;
        const founderId = company.founderId;
        if (!humanPlayerIds.has(founderId)) continue;
        if (awayPlayerId != null && founderId === awayPlayerId) continue;
        active.add(founderId);
    }
    return active;
}

/**
 * Queue policy questions for a newly achieved milestone
 * @param nowMs Real time (Unix ms) for vote deadline
 * @param policyVoteTimeoutMs Optional override; defaults to POLICY_VOTE_TIMEOUT_MS
 */
export function queuePolicyQuestionsForMilestone(
    macro: {
        policyDecisions: Map<string, PolicyDecision>;
        pendingPolicyQuestions: PendingPolicyQuestion[];
        resolvedPolicyQuestionIds?: Set<string>;
    },
    milestoneId: string,
    nowMs: number = Date.now(),
    policyVoteTimeoutMs?: number
): void {
    const timeoutMs = policyVoteTimeoutMs ?? POLICY_VOTE_TIMEOUT_MS;
    const questions = getPolicyQuestionsForMilestone(milestoneId, macro.policyDecisions);
    const voteDeadlineAt = nowMs + timeoutMs;
    const deadline = new Date(voteDeadlineAt);
    const resolvedIds = macro.resolvedPolicyQuestionIds;

    for (const question of questions) {
        if (resolvedIds?.has(question.id)) continue;
        const alreadyPending = macro.pendingPolicyQuestions.some(pq => pq.question.id === question.id && !pq.resolved);
        if (alreadyPending) continue;

        macro.pendingPolicyQuestions.push({
            question,
            votes: new Map(),
            deadline,
            voteDeadlineAt,
            resolved: false
        });
    }
}

/**
 * Record a player's policy vote
 * Returns error string or null on success
 */
export function recordPolicyVote(
    macro: { pendingPolicyQuestions: PendingPolicyQuestion[] },
    questionId: string,
    playerId: string,
    vote: 'yes' | 'no',
    lobbyDollars: number
): string | null {
    const pq = macro.pendingPolicyQuestions.find(p => p.question.id === questionId && !p.resolved);
    if (!pq) {
        return 'Policy question not found or already resolved';
    }
    if (!(pq.votes instanceof Map)) {
        throw new Error('PendingPolicyQuestion.votes must be a Map; state may not be deserialized');
    }
    if (pq.votes.has(playerId)) {
        return 'You have already voted on this question';
    }
    if (lobbyDollars < 0) {
        return 'Lobby dollars must be non-negative';
    }

    pq.votes.set(playerId, { vote, lobbyDollars });
    return null;
}

/**
 * Resolve pending policy questions that have passed their real-time vote deadline or have all human votes
 */
export function resolvePendingPolicyQuestionsByRealtimeDeadline(
    state: GameState,
    humanPlayerIds: Set<string>,
    nowMs: number
): boolean {
    const macro = state.macro;
    const toResolve = collectQuestionsToResolve(macro.pendingPolicyQuestions, humanPlayerIds, nowMs);

    for (const pq of toResolve) {
        resolveOneQuestion(state, macro, pq, humanPlayerIds);
    }

    macro.pendingPolicyQuestions = macro.pendingPolicyQuestions.filter(pq => !pq.resolved);
    return toResolve.length > 0;
}

/**
 * Cap policy decisions to prevent unbounded memory growth in long games.
 * Keeps the most recent decisions (Map maintains insertion order).
 */
export function prunePolicyDecisions(macro: { policyDecisions: Map<string, PolicyDecision> }): void {
    const map = macro.policyDecisions;
    if (!map || map.size <= MAX_POLICY_DECISIONS) return;
    const toDelete = map.size - MAX_POLICY_DECISIONS;
    const keys = Array.from(map.keys());
    for (let i = 0; i < toDelete; i++) {
        map.delete(keys[i]);
    }
}

/**
 * True if there is at least one pending policy question that at least one human has not voted on
 */
export function hasUnvotedPendingPolicy(
    macro: { pendingPolicyQuestions: PendingPolicyQuestion[] },
    humanPlayerIds: Set<string>
): boolean {
    if (!humanPlayerIds.size) return false;
    return macro.pendingPolicyQuestions.some(pq => {
        if (pq.resolved) return false;
        return Array.from(humanPlayerIds).some(id => !hasVote(pq, id));
    });
}
