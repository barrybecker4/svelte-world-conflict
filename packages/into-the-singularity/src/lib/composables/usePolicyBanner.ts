import type { MacroState, PendingPolicyQuestion } from '$lib/game/types';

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
    const secondsRemainder = totalSeconds % SECONDS_PER_MINUTE;
    const secondsString = secondsRemainder.toString();
    const paddedSeconds = secondsString.padStart(2, '0');
    return `${minutes}:${paddedSeconds}`;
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

/**
 * First pending policy question the player hasn't voted on.
 */
export function getPendingPolicyQuestion(
    macro: MacroState | null,
    playerId: string | null,
    companyActive: boolean
): PendingPolicyQuestion | null {
    const pendingQuestions = macro?.pendingPolicyQuestions;
    if (!pendingQuestions?.length || !playerId || !companyActive) return null;
    for (const question of pendingQuestions) {
        if (question.resolved) continue;
        if (!hasPlayerVoted(question, playerId)) return question;
    }
    return null;
}

function isQuestionUnresolved(question: PendingPolicyQuestion): boolean {
    return !question.resolved;
}

export function getHasPolicyVotePending(macro: MacroState | null): boolean {
    const pendingQuestions = macro?.pendingPolicyQuestions;
    if (!pendingQuestions) return false;
    return pendingQuestions.some(isQuestionUnresolved);
}

/**
 * True when there are pending proposals (deals being negotiated).
 * Game time is paused in this state so all players can respond.
 */
export function getHasDealPending(
    gameState: {
        proposals?: Map<string, { status: string }> | Record<string, { status: string }>;
    } | null
): boolean {
    const proposals = gameState?.proposals;
    if (!proposals) return false;
    const proposalMap =
        proposals instanceof Map
            ? proposals
            : new Map(Object.entries(proposals ?? {}));
    const proposalValues = proposalMap.values();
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
        if (earliest == null) {
            earliest = question.voteDeadlineAt;
            continue;
        }
        if (question.voteDeadlineAt < earliest) {
            earliest = question.voteDeadlineAt;
        }
    }
    return earliest;
}
