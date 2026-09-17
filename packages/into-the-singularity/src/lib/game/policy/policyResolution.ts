// Pending policy resolution: deadline, vote tally, outcome roll, effects, event log

import { v4 as uuidv4 } from 'uuid';
import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameState, MacroState } from '../types';
import type { PendingPolicyQuestion, PolicyDecision, PolicyQuestion } from '../types/policy';
import { calculateEffectiveProbability } from './lobbyProbability';
import { applyPolicyDecisionEffects } from './policyEffects';
import { buildPolicyAftermathParts, formatPolicyAftermathSummary } from './policyAftermath';
import { appendEvent } from '../utils/eventLogUtils';
import {
    buildMultiplierEventLinesFromDeltas,
    captureMacroMultiplierSnapshot,
    getMultiplierDeltas
} from '../macro/multiplierFeedback';
import { rollPolicyNarrativeCascades } from './policyNarrativeRolls';

export function assertPendingVotesMap(pq: PendingPolicyQuestion): void {
    if (!(pq.votes instanceof Map)) {
        throw new Error('PendingPolicyQuestion.votes must be a Map; state may not be deserialized');
    }
}

export function hasPlayerVotedOnPending(pq: PendingPolicyQuestion, playerId: string): boolean {
    assertPendingVotesMap(pq);
    return pq.votes.has(playerId);
}

function allHumansVoted(pq: PendingPolicyQuestion, humanPlayerIds: Set<string>): boolean {
    if (humanPlayerIds.size === 0) return false;
    return Array.from(humanPlayerIds).every(id => hasPlayerVotedOnPending(pq, id));
}

export function shouldResolvePendingQuestion(
    pq: PendingPolicyQuestion,
    humanPlayerIds: Set<string>,
    nowMs: number
): boolean {
    if (pq.resolved) return false;
    // Missing deadline is treated as already expired so a bad snapshot cannot freeze time forever.
    const expired = pq.voteDeadlineAt == null || nowMs >= pq.voteDeadlineAt;
    return expired || allHumansVoted(pq, humanPlayerIds);
}

export function collectQuestionsToResolve(
    pendingPolicyQuestions: PendingPolicyQuestion[],
    humanPlayerIds: Set<string>,
    nowMs: number
): PendingPolicyQuestion[] {
    const toResolve: PendingPolicyQuestion[] = [];
    for (const pq of pendingPolicyQuestions) {
        if (shouldResolvePendingQuestion(pq, humanPlayerIds, nowMs)) {
            toResolve.push(pq);
        }
    }
    return toResolve;
}

export function buildPolicyDecision(
    pq: PendingPolicyQuestion,
    outcome: 'yes' | 'no',
    effectiveProbability: number,
    resolvedAt: Date
): PolicyDecision {
    assertPendingVotesMap(pq);
    return {
        questionId: pq.question.id,
        outcome,
        effectiveProbability,
        resolvedAt,
        votes: Object.fromEntries(pq.votes)
    };
}

export type PolicyResolvedBy = 'vote' | 'scenario_axis' | 'scenario_base_probability';

function appendPolicyResolvedEvent(
    state: GameState,
    pq: PendingPolicyQuestion,
    outcome: 'yes' | 'no',
    effectiveProbability: number,
    multiplierEffects: string[],
    resolvedBy: PolicyResolvedBy = 'vote'
): void {
    const consequence = outcome === 'yes' ? pq.question.consequenceYes : pq.question.consequenceNo;
    const aftermathParts = buildPolicyAftermathParts(pq.question, outcome);
    const aftermathSummary = formatPolicyAftermathSummary(aftermathParts);
    const resultLabel = outcome.toUpperCase();
    const title = `${pq.question.questionText} ${resultLabel}`;
    const event = {
        id: uuidv4(),
        type: 'policy_resolved' as const,
        timestamp: new Date(state.currentDate),
        title,
        description: aftermathSummary || (consequence ?? ''),
        data: {
            questionId: pq.question.id,
            questionText: pq.question.questionText,
            outcome,
            effectiveProbability,
            consequence,
            aftermathSummary: aftermathSummary || undefined,
            aftermathMacroHints: aftermathParts.macroHints.length ? aftermathParts.macroHints : undefined,
            aftermathIndustryLine: aftermathParts.aftermathIndustryLine || undefined,
            multiplierEffects: multiplierEffects.length ? multiplierEffects : undefined,
            ...(resolvedBy !== 'vote' ? { resolvedBy } : {})
        }
    };
    appendEvent(state, event);
}

/** Synthetic pending row for scenario auto-resolve (never shown in UI). */
export function createSyntheticPendingPolicyQuestion(question: PolicyQuestion, nowMs: number): PendingPolicyQuestion {
    return {
        question,
        votes: new Map(),
        deadline: new Date(nowMs),
        voteDeadlineAt: nowMs,
        resolved: false
    };
}

/**
 * Commit a policy outcome (effects, ledger, event log). Shared by vote resolution and scenario auto-resolve.
 */
export function commitPolicyResolutionOutcome(
    state: GameState,
    macro: MacroState,
    pq: PendingPolicyQuestion,
    outcome: 'yes' | 'no',
    effectiveProbability: number,
    resolvedBy: PolicyResolvedBy = 'vote',
    narrativeRng?: RandomNumberGenerator
): void {
    assertPendingVotesMap(pq);

    const multiplierBefore = captureMacroMultiplierSnapshot(macro);
    applyPolicyDecisionEffects(macro, pq.question, outcome);
    const multiplierAfter = captureMacroMultiplierSnapshot(macro);
    const multiplierEffects = buildMultiplierEventLinesFromDeltas(
        getMultiplierDeltas(multiplierBefore, multiplierAfter)
    );

    const decision = buildPolicyDecision(pq, outcome, effectiveProbability, new Date(state.currentDate));
    macro.policyDecisions.set(pq.question.id, decision);
    if (!macro.policyOutcomeLedger) {
        macro.policyOutcomeLedger = new Map();
    }
    macro.policyOutcomeLedger.set(pq.question.id, outcome);
    pq.resolved = true;
    if (!macro.resolvedPolicyQuestionIds) {
        macro.resolvedPolicyQuestionIds = new Set();
    }
    macro.resolvedPolicyQuestionIds.add(pq.question.id);

    appendPolicyResolvedEvent(state, pq, outcome, effectiveProbability, multiplierEffects, resolvedBy);

    rollPolicyNarrativeCascades(state, pq.question.id, outcome, narrativeRng);
}

/**
 * Record silent abstain for active humans who never voted (wall-clock expiry path).
 * Abstain does not shift lobby odds; it only marks participation for the decision ledger.
 */
export function recordAbstainsForNonVoters(pq: PendingPolicyQuestion, humanPlayerIds: Set<string>): void {
    assertPendingVotesMap(pq);
    for (const id of humanPlayerIds) {
        if (!pq.votes.has(id)) {
            pq.votes.set(id, { vote: 'abstain', lobbyDollars: 0 });
        }
    }
}

export function resolveOneQuestion(
    state: GameState,
    macro: MacroState,
    pq: PendingPolicyQuestion,
    humanPlayerIds: Set<string>,
    simulationRng: RandomNumberGenerator
): void {
    assertPendingVotesMap(pq);
    recordAbstainsForNonVoters(pq, humanPlayerIds);
    const numPlayers = Math.max(1, humanPlayerIds.size);
    const effectiveProbability = calculateEffectiveProbability(pq.question.baseProbability, pq.votes, numPlayers);
    const roll = simulationRng.next();
    const outcome: 'yes' | 'no' = roll < effectiveProbability ? 'yes' : 'no';

    commitPolicyResolutionOutcome(state, macro, pq, outcome, effectiveProbability, 'vote', simulationRng);
}

/**
 * Scenario preset: fixed outcome (no roll). effectiveProbability recorded as 1.
 */
export function applyScenarioDeterministicPolicy(
    state: GameState,
    macro: MacroState,
    question: PendingPolicyQuestion['question'],
    outcome: 'yes' | 'no',
    nowMs: number,
    narrativeRng?: RandomNumberGenerator
): void {
    const pq = createSyntheticPendingPolicyQuestion(question, nowMs);
    commitPolicyResolutionOutcome(state, macro, pq, outcome, 1, 'scenario_axis', narrativeRng);
}

/**
 * Scenario combo axis conflict: roll once against base probability (empty votes).
 */
export function applyScenarioBaseProbabilityPolicy(
    state: GameState,
    macro: MacroState,
    question: PendingPolicyQuestion['question'],
    nowMs: number,
    simulationRng: RandomNumberGenerator
): void {
    const pq = createSyntheticPendingPolicyQuestion(question, nowMs);
    const effectiveProbability = calculateEffectiveProbability(question.baseProbability, pq.votes, 1);
    const roll = simulationRng.next();
    const outcome: 'yes' | 'no' = roll < effectiveProbability ? 'yes' : 'no';
    commitPolicyResolutionOutcome(
        state,
        macro,
        pq,
        outcome,
        effectiveProbability,
        'scenario_base_probability',
        simulationRng
    );
}
