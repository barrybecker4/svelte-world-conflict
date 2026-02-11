// Policy question queue and resolution logic

import { v4 as uuidv4 } from 'uuid';
import type { GameState, GameEvent } from '../types';
import type { PendingPolicyQuestion, PolicyDecision } from '../types/policy';
import { getPolicyQuestionsForMilestone } from './policyQuestions';
import { calculateEffectiveProbability } from './lobbyProbability';
import { applyPolicyDecisionEffects } from './policyEffects';
import { POLICY_VOTE_TIMEOUT_MS, MAX_EVENT_LOG_SIZE } from '../constants/gameConstants';
import { logger } from 'multiplayer-framework/shared';

/**
 * Queue policy questions for a newly achieved milestone
 * @param nowMs Real time (Unix ms) for vote deadline
 */
export function queuePolicyQuestionsForMilestone(
    macro: { policyDecisions: Map<string, PolicyDecision>; pendingPolicyQuestions: PendingPolicyQuestion[] },
    milestoneId: string,
    currentDate: Date,
    nowMs: number = Date.now()
): void {
    const policyDecisionsMap = new Map<string, { outcome: 'yes' | 'no' }>();
    for (const [id, decision] of macro.policyDecisions) {
        policyDecisionsMap.set(id, { outcome: decision.outcome });
    }

    const questions = getPolicyQuestionsForMilestone(milestoneId, policyDecisionsMap);
    const voteDeadlineAt = nowMs + POLICY_VOTE_TIMEOUT_MS;
    const deadline = new Date(voteDeadlineAt);

    const added: string[] = [];
    for (const question of questions) {
        // Avoid duplicates - check if already pending
        const alreadyPending = macro.pendingPolicyQuestions.some(
            (pq) => pq.question.id === question.id && !pq.resolved
        );
        if (alreadyPending) continue;

        macro.pendingPolicyQuestions.push({
            question,
            votes: new Map(),
            deadline,
            voteDeadlineAt,
            resolved: false,
        });
        added.push(question.id);
    }
    if (added.length > 0) {
        logger.info(
            `[PolicyQueue] Queued ${added.length} policy question(s) for milestone "${milestoneId}": [${added.join(', ')}], ` +
                `vote deadline ${deadline.toISOString()}, total pending: ${macro.pendingPolicyQuestions.filter((pq) => !pq.resolved).length}`
        );
    } else if (questions.length > 0) {
        logger.info(
            `[PolicyQueue] All ${questions.length} question(s) for milestone "${milestoneId}" already pending`
        );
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
    const pq = macro.pendingPolicyQuestions.find(
        (p) => p.question.id === questionId && !p.resolved
    );
    if (!pq) {
        return 'Policy question not found or already resolved';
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
    let anyResolved = false;

    const toResolve: PendingPolicyQuestion[] = [];
    for (const pq of macro.pendingPolicyQuestions) {
        if (pq.resolved) continue;
        const expired = pq.voteDeadlineAt != null && nowMs >= pq.voteDeadlineAt;
        const allVoted =
            humanPlayerIds.size > 0 &&
            Array.from(humanPlayerIds).every((id) =>
                pq.votes instanceof Map ? pq.votes.has(id) : id in (pq.votes || {})
            );
        if (expired || allVoted) {
            toResolve.push(pq);
        }
    }

    for (const pq of toResolve) {
        const numPlayers = Math.max(1, humanPlayerIds.size);
        const effectiveProbability = calculateEffectiveProbability(
            pq.question.baseProbability,
            pq.votes,
            numPlayers
        );

        const roll = Math.random();
        const outcome: 'yes' | 'no' = roll < effectiveProbability ? 'yes' : 'no';

        applyPolicyDecisionEffects(macro, pq.question, outcome);

        const decision: PolicyDecision = {
            questionId: pq.question.id,
            outcome,
            effectiveProbability,
            resolvedAt: new Date(state.currentDate),
            votes: Object.fromEntries(pq.votes instanceof Map ? pq.votes : new Map(Object.entries(pq.votes || {}))),
        };

        macro.policyDecisions.set(pq.question.id, decision);
        pq.resolved = true;
        anyResolved = true;

        const voteCount = pq.votes instanceof Map ? pq.votes.size : Object.keys(pq.votes || {}).length;
        logger.info(
            `[PolicyQueue] Resolved policy question "${pq.question.id}" (deadline or all voted): outcome=${outcome}, votes=${voteCount}`
        );

        const consequence =
            outcome === 'yes' ? pq.question.consequenceYes : pq.question.consequenceNo;
        state.eventLog.push({
            id: uuidv4(),
            type: 'policy_resolved',
            timestamp: new Date(state.currentDate),
            title: 'Policy Decision Resolved',
            description: `${pq.question.questionText} Result: ${outcome.toUpperCase()}. ${consequence || ''}`,
            data: {
                questionId: pq.question.id,
                questionText: pq.question.questionText,
                outcome,
                effectiveProbability,
                consequence,
            },
        });
    }

    if (anyResolved && state.eventLog.length > MAX_EVENT_LOG_SIZE) {
        state.eventLog = state.eventLog.slice(-MAX_EVENT_LOG_SIZE);
    }

    macro.pendingPolicyQuestions = macro.pendingPolicyQuestions.filter((pq) => !pq.resolved);

    return anyResolved;
}

/**
 * True if there is at least one pending policy question that at least one human has not voted on
 */
export function hasUnvotedPendingPolicy(
    macro: { pendingPolicyQuestions: PendingPolicyQuestion[] },
    humanPlayerIds: Set<string>
): boolean {
    if (!humanPlayerIds.size) return false;
    return macro.pendingPolicyQuestions.some((pq) => {
        if (pq.resolved) return false;
        return Array.from(humanPlayerIds).some((id) =>
            pq.votes instanceof Map ? !pq.votes.has(id) : !(id in (pq.votes || {}))
        );
    });
}
