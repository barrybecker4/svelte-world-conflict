import type { MacroState, PendingPolicyQuestion } from '$lib/game/types';
import { getProposalValues } from './policyProposalUtils';

const MILLISECONDS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

export function formatPolicyCountdown(
    deadlineAt: number | undefined,
    now: number
): string | null {
    if (deadlineAt == null) return null;
    const remainingMilliseconds = Math.max(0, deadlineAt - now);
    const totalSeconds = Math.floor(remainingMilliseconds / MILLISECONDS_PER_SECOND);
    const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
    const seconds = (totalSeconds % SECONDS_PER_MINUTE).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
}

function hasPlayerVoted(
    question: PendingPolicyQuestion,
    playerId: string | null
): boolean {
    if (!playerId) return false;
    const votes = question.votes;
    if (votes instanceof Map) return votes.has(playerId);
    const votesRecord = votes ?? {};
    return playerId in votesRecord;
}

export function getPendingPolicyQuestion(
    macro: MacroState | null,
    playerId: string | null,
    companyActive: boolean,
    /** Client-only: question ids we already submitted a vote for but state may not show yet (stale WS/API). */
    optimisticVotedQuestionIds?: Set<string> | null
): PendingPolicyQuestion | null {
    const pendingQuestions = macro?.pendingPolicyQuestions;
    if (!pendingQuestions?.length || !playerId || !companyActive) return null;
    for (const question of pendingQuestions) {
        if (question.resolved) continue;
        if (optimisticVotedQuestionIds?.has(question.question.id)) continue;
        if (!hasPlayerVoted(question, playerId)) return question;
    }
    return null;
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
    const pendingQuestions = macro?.pendingPolicyQuestions;
    if (!pendingQuestions?.length || !playerId || !companyActive) return null;
    for (const question of pendingQuestions) {
        if (!question.resolved) return question;
    }
    return null;
}

export function getHasPolicyVotePending(macro: MacroState | null): boolean {
    const pendingQuestions = macro?.pendingPolicyQuestions;
    if (!pendingQuestions) return false;
    return pendingQuestions.some((question) => !question.resolved);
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
        if (earliest == null || question.voteDeadlineAt < earliest) {
            earliest = question.voteDeadlineAt;
        }
    }
    return earliest;
}
