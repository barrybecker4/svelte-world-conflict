// Policy question queue and resolution orchestration

import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameState } from '../types';
import type { PendingPolicyQuestion, PolicyDecision } from '../types/policy';
import { getPolicyQuestionsForMilestone } from './policyQuestions';
import {
    buildPolicyMacroGateContext,
    meetsPolicyMacroRequirements,
    policyQuestionForMacroGate
} from './policyMacroRequirements';
import {
    assertPendingVotesMap,
    applyScenarioBaseProbabilityPolicy,
    applyScenarioDeterministicPolicy,
    collectQuestionsToResolve,
    hasPlayerVotedOnPending,
    resolveOneQuestion
} from './policyResolution';
import { getPolicyScenarioResolution } from './policyScenarios';
import { POLICY_VOTE_TIMEOUT_MS, MAX_POLICY_DECISIONS } from '#lib/game/constants/index.js';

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
 * Drop unresolved pending rows whose macro gates are no longer satisfied (e.g. legacy saves
 * queued before macroRequirements existed, or fiat confidence recovered above the threshold).
 */
export function prunePendingPolicyQuestionsByMacroGate(macro: {
    pendingPolicyQuestions: PendingPolicyQuestion[];
    fiatConfidence?: number;
}): void {
    const gate = buildPolicyMacroGateContext(macro);
    macro.pendingPolicyQuestions = macro.pendingPolicyQuestions.filter(pq => {
        if (pq.resolved) return true;
        return meetsPolicyMacroRequirements(policyQuestionForMacroGate(pq.question), gate);
    });
}

function enqueuePlayerVoteQuestions(
    macro: {
        policyDecisions: Map<string, PolicyDecision>;
        pendingPolicyQuestions: PendingPolicyQuestion[];
        resolvedPolicyQuestionIds?: Set<string>;
        policyOutcomeLedger?: Map<string, 'yes' | 'no'>;
        fiatConfidence?: number;
    },
    milestoneId: string,
    voteDeadlineAt: number,
    deadline: Date
): void {
    const questions = getPolicyQuestionsForMilestone(
        milestoneId,
        macro.policyDecisions,
        macro.policyOutcomeLedger,
        buildPolicyMacroGateContext(macro)
    );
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
 * Queue policy questions for a newly achieved milestone
 * @param macro
 * @param milestoneId
 * @param nowMs Real time (Unix ms) for vote deadline
 * @param policyVoteTimeoutMs Optional override; defaults to POLICY_VOTE_TIMEOUT_MS
 * @param state
 * @param simulationRng Required when `state.config.policyScenario` can yield `base_probability` auto-resolves.
 */
export function queuePolicyQuestionsForMilestone(
    macro: {
        policyDecisions: Map<string, PolicyDecision>;
        pendingPolicyQuestions: PendingPolicyQuestion[];
        resolvedPolicyQuestionIds?: Set<string>;
        policyOutcomeLedger?: Map<string, 'yes' | 'no'>;
        fiatConfidence?: number;
    },
    milestoneId: string,
    nowMs: number = Date.now(),
    policyVoteTimeoutMs?: number,
    state?: GameState,
    simulationRng?: RandomNumberGenerator
): void {
    const timeoutMs = policyVoteTimeoutMs ?? POLICY_VOTE_TIMEOUT_MS;
    const voteDeadlineAt = nowMs + timeoutMs;
    const deadline = new Date(voteDeadlineAt);
    const scenarioId = state?.config?.policyScenario;

    prunePendingPolicyQuestionsByMacroGate(macro);

    if (!state || !scenarioId) {
        enqueuePlayerVoteQuestions(macro, milestoneId, voteDeadlineAt, deadline);
        return;
    }

    const resolvedIds = macro.resolvedPolicyQuestionIds;

    // Resolve scenario-driven questions one at a time so prerequisite chains update the ledger between steps.
    for (;;) {
        const questions = getPolicyQuestionsForMilestone(
            milestoneId,
            macro.policyDecisions,
            macro.policyOutcomeLedger,
            buildPolicyMacroGateContext(state?.macro ?? macro)
        );
        let didAuto = false;
        for (const question of questions) {
            if (resolvedIds?.has(question.id)) continue;
            const alreadyPending = macro.pendingPolicyQuestions.some(
                pq => pq.question.id === question.id && !pq.resolved
            );
            if (alreadyPending) continue;

            const resolution = getPolicyScenarioResolution(scenarioId, question);
            if (resolution.kind === 'deterministic') {
                applyScenarioDeterministicPolicy(
                    state,
                    state.macro,
                    question,
                    resolution.outcome,
                    nowMs,
                    simulationRng
                );
                didAuto = true;
                break;
            }
            if (resolution.kind === 'base_probability') {
                if (!simulationRng) {
                    throw new Error(
                        'queuePolicyQuestionsForMilestone: simulationRng is required for scenario base_probability resolution'
                    );
                }
                applyScenarioBaseProbabilityPolicy(state, state.macro, question, nowMs, simulationRng);
                didAuto = true;
                break;
            }
        }
        if (didAuto) continue;

        for (const question of questions) {
            if (resolvedIds?.has(question.id)) continue;
            const alreadyPending = macro.pendingPolicyQuestions.some(
                pq => pq.question.id === question.id && !pq.resolved
            );
            if (alreadyPending) continue;

            const resolution = getPolicyScenarioResolution(scenarioId, question);
            if (resolution.kind !== 'player_vote') continue;

            macro.pendingPolicyQuestions.push({
                question,
                votes: new Map(),
                deadline,
                voteDeadlineAt,
                resolved: false
            });
        }
        break;
    }
}

/**
 * After a policy decision resolves, prerequisites for other questions on the same tech milestone may
 * now be satisfied. Re-run enqueue for every achieved milestone so dependent questions (e.g.
 * `fusion_commons` after `energy_developing_transition`) are not lost.
 */
export function requeuePolicyQuestionsFromAchievedMilestones(
    macro: {
        policyDecisions: Map<string, PolicyDecision>;
        pendingPolicyQuestions: PendingPolicyQuestion[];
        resolvedPolicyQuestionIds?: Set<string>;
        achievedMilestones?: string[];
        policyOutcomeLedger?: Map<string, 'yes' | 'no'>;
        fiatConfidence?: number;
    },
    nowMs: number,
    policyVoteTimeoutMs?: number,
    state?: GameState,
    simulationRng?: RandomNumberGenerator
): void {
    const milestones = macro.achievedMilestones ?? [];
    for (const milestoneId of milestones) {
        queuePolicyQuestionsForMilestone(macro, milestoneId, nowMs, policyVoteTimeoutMs, state, simulationRng);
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
    assertPendingVotesMap(pq);
    if (pq.votes.has(playerId)) {
        return 'You have already voted on this question';
    }
    if (!Number.isFinite(lobbyDollars)) {
        return 'Lobby dollars must be a finite number';
    }
    if (lobbyDollars < 0) {
        return 'Lobby dollars must be non-negative';
    }

    pq.votes.set(playerId, { vote, lobbyDollars });
    return null;
}

/**
 * Resolve pending policy questions that have passed their real-time vote deadline or have all human votes.
 * Resolved entries are removed from pendingPolicyQuestions (not retained for history in this array).
 */
export function resolvePendingPolicyQuestionsByRealtimeDeadline(
    state: GameState,
    humanPlayerIds: Set<string>,
    nowMs: number,
    simulationRng: RandomNumberGenerator
): boolean {
    const macro = state.macro;
    const toResolve = collectQuestionsToResolve(macro.pendingPolicyQuestions, humanPlayerIds, nowMs);
    const policyVoteTimeoutMs = state.config?.policyVoteTimeoutMs;

    for (const pq of toResolve) {
        resolveOneQuestion(state, macro, pq, humanPlayerIds, simulationRng);
        requeuePolicyQuestionsFromAchievedMilestones(macro, nowMs, policyVoteTimeoutMs, state, simulationRng);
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
    const pending = macro.pendingPolicyQuestions ?? [];
    return pending.some(pq => {
        if (pq.resolved) return false;
        return Array.from(humanPlayerIds).some(id => !hasPlayerVotedOnPending(pq, id));
    });
}
