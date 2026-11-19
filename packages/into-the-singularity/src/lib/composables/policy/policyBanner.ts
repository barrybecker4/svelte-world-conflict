import type { GameState, MacroState, PendingPolicyQuestion } from '#lib/game/types.js';
import { getActiveHumanPlayerIds } from '#lib/game/policy/policyQueue.js';
import { getProposalValues } from './policyProposalUtils';
import { hasPlayerPolicyVote, questionIdHasRecordedDecision } from '#lib/game/utils/policyShape.js';

const MILLISECONDS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

export function formatPolicyCountdown(deadlineAt: number | undefined, now: number): string | null {
    if (deadlineAt == null) return null;
    const remainingMilliseconds = Math.max(0, deadlineAt - now);
    const totalSeconds = Math.floor(remainingMilliseconds / MILLISECONDS_PER_SECOND);
    const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
    const seconds = (totalSeconds % SECONDS_PER_MINUTE).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
}

function findNextUnresolvedPolicyQuestion(
    macro: MacroState | null,
    playerId: string | null,
    companyActive: boolean,
    skipWhenPlayerAlreadyVoted: boolean
): PendingPolicyQuestion | null {
    const pendingQuestions = macro?.pendingPolicyQuestions;
    if (!pendingQuestions?.length || !playerId || !companyActive) return null;
    for (const question of pendingQuestions) {
        if (question.resolved) continue;
        const qid = question.question?.id;
        if (qid != null && questionIdHasRecordedDecision(macro?.policyDecisions, qid)) continue;
        if (skipWhenPlayerAlreadyVoted && hasPlayerPolicyVote(question, playerId)) continue;
        return question;
    }
    return null;
}

export function getPendingPolicyQuestion(
    macro: MacroState | null,
    playerId: string | null,
    companyActive: boolean
): PendingPolicyQuestion | null {
    return findNextUnresolvedPolicyQuestion(macro, playerId, companyActive, true);
}

/**
 * First unresolved policy row (ignores vote / optimistic sets). Used so the UI can still offer
 * "View policy" when time is paused but this player has already voted or is waiting on others.
 */
export function getFirstUnresolvedPendingPolicyQuestion(
    macro: MacroState | null,
    playerId: string | null,
    companyActive: boolean
): PendingPolicyQuestion | null {
    return findNextUnresolvedPolicyQuestion(macro, playerId, companyActive, false);
}

export function getHasPolicyVotePending(macro: MacroState | null): boolean {
    const pendingQuestions = macro?.pendingPolicyQuestions;
    if (!pendingQuestions) return false;
    return pendingQuestions.some(question => {
        if (question.resolved) return false;
        const qid = question.question?.id;
        if (qid != null && questionIdHasRecordedDecision(macro?.policyDecisions, qid)) return false;
        return true;
    });
}

/**
 * True only while at least one **active** human still must vote on a pending row (matches server
 * `hasUnvotedPendingPolicy`). Prefer this for “time paused for policy” UI: raw
 * {@link getHasPolicyVotePending} stays true if a stale unresolved row exists after everyone voted,
 * which wrongly keeps the cyan banner up until the next tick resolves the question.
 */
export function hasPendingPolicyAwaitingActiveHumanVote(
    macro: MacroState | null,
    gameState: GameState | null,
    humanPlayerIds: Set<string>
): boolean {
    // Authoritative server flag from serializeGameState / tick presentation; stale pending rows
    // must not keep the banner up after everyone has voted.
    if (macro?.policyPauseForHumanVotes === false) {
        return false;
    }
    if (!humanPlayerIds.size || !gameState) {
        return getHasPolicyVotePending(macro);
    }
    const activeHumanIds = getActiveHumanPlayerIds(gameState, humanPlayerIds);
    if (!activeHumanIds.size) {
        return getHasPolicyVotePending(macro);
    }
    const pendingQuestions = macro?.pendingPolicyQuestions;
    if (!pendingQuestions?.length) return false;

    for (const pq of pendingQuestions) {
        if (pq.resolved) continue;
        const qid = pq.question?.id;
        if (qid != null && questionIdHasRecordedDecision(macro?.policyDecisions, qid)) continue;

        for (const pid of activeHumanIds) {
            if (!hasPlayerPolicyVote(pq, pid)) {
                return true;
            }
        }
    }
    return false;
}

export function getHasDealPending(
    gameState: {
        proposals?: Map<string, { status: string }> | Record<string, { status: string }>;
    } | null
): boolean {
    const proposalValues = getProposalValues(gameState?.proposals);
    for (const proposal of proposalValues) {
        if (proposal.status === 'pending') return true;
    }
    return false;
}

export function getEarliestPolicyDeadlineAt(macro: MacroState | null): number | null {
    const pendingQuestions = macro?.pendingPolicyQuestions;
    if (!pendingQuestions?.length) return null;
    let earliest: number | null = null;
    for (const question of pendingQuestions) {
        if (question.resolved || question.voteDeadlineAt == null) continue;
        const qid = question.question?.id;
        if (qid != null && questionIdHasRecordedDecision(macro?.policyDecisions, qid)) continue;
        if (earliest == null || question.voteDeadlineAt < earliest) {
            earliest = question.voteDeadlineAt;
        }
    }
    return earliest;
}

/** Earliest wall-clock respond deadline among pending proposals (for pause banner countdown). */
export function getEarliestDealRespondDeadlineAt(gameState: {
    proposals?: Map<string, { status: string; respondDeadlineAt?: number }> | Record<string, { status: string; respondDeadlineAt?: number }>;
} | null): number | null {
    const proposalValues = getProposalValues(gameState?.proposals);
    let earliest: number | null = null;
    for (const proposal of proposalValues) {
        if (proposal.status !== 'pending') continue;
        const at = proposal.respondDeadlineAt;
        if (at == null) continue;
        if (earliest == null || at < earliest) earliest = at;
    }
    return earliest;
}
