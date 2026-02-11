// Policy question queue and resolution logic

import { v4 as uuidv4 } from 'uuid';
import type { GameState, GameEvent } from '../types';
import type { PendingPolicyQuestion, PolicyDecision } from '../types/policy';
import { getPolicyQuestionsForMilestone } from './policyQuestions';
import { calculateEffectiveProbability } from './lobbyProbability';
import { applyPolicyDecisionEffects } from './policyEffects';
import { addDays } from '../utils/dateUtils';
import { POLICY_QUESTION_DEADLINE_DAYS } from '../constants/gameConstants';
import { logger } from 'multiplayer-framework/shared';

/**
 * Queue policy questions for a newly achieved milestone
 */
export function queuePolicyQuestionsForMilestone(
    macro: { policyDecisions: Map<string, PolicyDecision>; pendingPolicyQuestions: PendingPolicyQuestion[] },
    milestoneId: string,
    currentDate: Date
): void {
    const policyDecisionsMap = new Map<string, { outcome: 'yes' | 'no' }>();
    for (const [id, decision] of macro.policyDecisions) {
        policyDecisionsMap.set(id, { outcome: decision.outcome });
    }

    const questions = getPolicyQuestionsForMilestone(milestoneId, policyDecisionsMap);
    const deadline = addDays(currentDate, POLICY_QUESTION_DEADLINE_DAYS);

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
            resolved: false,
        });
        added.push(question.id);
    }
    if (added.length > 0) {
        logger.info(
            `[PolicyQueue] Queued ${added.length} policy question(s) for milestone "${milestoneId}": [${added.join(', ')}], ` +
                `deadline ${deadline.toISOString()}, total pending: ${macro.pendingPolicyQuestions.filter((pq) => !pq.resolved).length}`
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
 * Resolve pending policy questions that have passed their deadline
 */
export function resolvePendingPolicyQuestions(
    state: GameState,
    humanPlayerIds: Set<string>
): GameEvent[] {
    const events: GameEvent[] = [];
    const now = state.currentDate;
    const macro = state.macro;

    // Resolve questions past deadline
    const toResolve: PendingPolicyQuestion[] = [];
    for (const pq of macro.pendingPolicyQuestions) {
        if (pq.resolved) continue;
        if (now >= pq.deadline) {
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
            resolvedAt: new Date(now),
            votes: Object.fromEntries(pq.votes),
        };

        macro.policyDecisions.set(pq.question.id, decision);
        pq.resolved = true;

        const voteCount = pq.votes instanceof Map ? pq.votes.size : Object.keys(pq.votes || {}).length;
        logger.info(
            `[PolicyQueue] Resolved policy question "${pq.question.id}" (past deadline): outcome=${outcome}, votes=${voteCount}`
        );

        const consequence =
            outcome === 'yes' ? pq.question.consequenceYes : pq.question.consequenceNo;

        events.push({
            id: uuidv4(),
            type: 'policy_resolved',
            timestamp: new Date(now),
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

    // Remove resolved questions from pending
    macro.pendingPolicyQuestions = macro.pendingPolicyQuestions.filter((pq) => !pq.resolved);

    return events;
}
