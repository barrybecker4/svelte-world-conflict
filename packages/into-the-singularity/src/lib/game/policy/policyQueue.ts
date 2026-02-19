// Policy question queue and resolution logic

import { v4 as uuidv4 } from 'uuid';
import type { GameState, GameEvent } from '../types';
import type { PendingPolicyQuestion, PolicyDecision } from '../types/policy';
import { getPolicyQuestionsForMilestone } from './policyQuestions';
import { calculateEffectiveProbability } from './lobbyProbability';
import { applyPolicyDecisionEffects } from './policyEffects';
import { POLICY_VOTE_TIMEOUT_MS, MAX_POLICY_DECISIONS } from '../constants/gameConstants';
import { appendEvent } from '../utils/eventLogUtils';
import { logger } from 'multiplayer-framework/shared';

/**
 * Human players who can vote on policy (have an active company). Used so policy resolves
 * when all active humans have voted; bankrupt humans are excluded.
 */
export function getActiveHumanPlayerIds(state: GameState, humanPlayerIds: Set<string>): Set<string> {
    const active = new Set<string>();
    for (const company of state.companies.values()) {
        if (company.status === 'active' && humanPlayerIds.has(company.founderId)) {
            active.add(company.founderId);
        }
    }
    return active;
}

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
        logger.debug(
            `[PolicyQueue] Queued ${added.length} policy question(s) for milestone "${milestoneId}": [${added.join(', ')}]`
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

        logger.debug(`[PolicyQueue] Resolved policy question "${pq.question.id}": outcome=${outcome}`);

        const consequence =
            outcome === 'yes' ? pq.question.consequenceYes : pq.question.consequenceNo;
        const resultLabel = outcome.toUpperCase();
        appendEvent(state, {
            id: uuidv4(),
            type: 'policy_resolved',
            timestamp: new Date(state.currentDate),
            title: `${pq.question.questionText} ${resultLabel}`,
            description: consequence ?? '',
            data: {
                questionId: pq.question.id,
                questionText: pq.question.questionText,
                outcome,
                effectiveProbability,
                consequence,
            },
        });
    }

    macro.pendingPolicyQuestions = macro.pendingPolicyQuestions.filter((pq) => !pq.resolved);

    return anyResolved;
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
    return macro.pendingPolicyQuestions.some((pq) => {
        if (pq.resolved) return false;
        return Array.from(humanPlayerIds).some((id) =>
            pq.votes instanceof Map ? !pq.votes.has(id) : !(id in (pq.votes || {}))
        );
    });
}
