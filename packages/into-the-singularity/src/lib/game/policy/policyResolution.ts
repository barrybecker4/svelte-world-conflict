// Pending policy resolution: deadline, vote tally, outcome roll, effects, event log

import { v4 as uuidv4 } from 'uuid';
import type { GameState, MacroState } from '../types';
import type { PendingPolicyQuestion, PolicyDecision } from '../types/policy';
import { calculateEffectiveProbability } from './lobbyProbability';
import { applyPolicyDecisionEffects } from './policyEffects';
import { buildPolicyAftermathParts, formatPolicyAftermathSummary } from './policyAftermath';
import { appendEvent } from '../utils/eventLogUtils';
import {
    buildMultiplierEventLinesFromDeltas,
    captureMacroMultiplierSnapshot,
    getMultiplierDeltas
} from '../macro/multiplierFeedback';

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
    const expired = pq.voteDeadlineAt != null && nowMs >= pq.voteDeadlineAt;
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

function appendPolicyResolvedEvent(
    state: GameState,
    pq: PendingPolicyQuestion,
    outcome: 'yes' | 'no',
    effectiveProbability: number,
    multiplierEffects: string[]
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
            multiplierEffects: multiplierEffects.length ? multiplierEffects : undefined
        }
    };
    appendEvent(state, event);
}

export function resolveOneQuestion(
    state: GameState,
    macro: MacroState,
    pq: PendingPolicyQuestion,
    humanPlayerIds: Set<string>
): void {
    assertPendingVotesMap(pq);
    const numPlayers = Math.max(1, humanPlayerIds.size);
    const effectiveProbability = calculateEffectiveProbability(pq.question.baseProbability, pq.votes, numPlayers);
    const roll = Math.random();
    const outcome: 'yes' | 'no' = roll < effectiveProbability ? 'yes' : 'no';

    const multiplierBefore = captureMacroMultiplierSnapshot(macro);
    applyPolicyDecisionEffects(macro, pq.question, outcome);
    const multiplierAfter = captureMacroMultiplierSnapshot(macro);
    const multiplierEffects = buildMultiplierEventLinesFromDeltas(getMultiplierDeltas(multiplierBefore, multiplierAfter));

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

    appendPolicyResolvedEvent(state, pq, outcome, effectiveProbability, multiplierEffects);
}
