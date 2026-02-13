import type { MacroState, PendingPolicyQuestion } from '$lib/game/types';

export function formatPolicyCountdown(
    deadlineAt: number | undefined,
    now: number
): string | null {
    if (deadlineAt == null) return null;
    const remainingMs = Math.max(0, deadlineAt - now);
    const s = Math.floor(remainingMs / 1000);
    const m = Math.floor(s / 60);
    return `${m}:${(s % 60).toString().padStart(2, '0')}`;
}

function hasPlayerVoted(pq: PendingPolicyQuestion, playerId: string | null): boolean {
    if (!playerId) return false;
    const votes = pq.votes;
    return votes instanceof Map ? votes.has(playerId) : playerId in (votes || {});
}

/**
 * First pending policy question the player hasn't voted on.
 */
export function getPendingPolicyQuestion(
    macro: MacroState | null,
    playerId: string | null,
    companyActive: boolean
): PendingPolicyQuestion | null {
    const m = macro?.pendingPolicyQuestions;
    if (!m?.length || !playerId || !companyActive) return null;
    for (const pq of m) {
        if (pq.resolved) continue;
        if (!hasPlayerVoted(pq, playerId)) return pq;
    }
    return null;
}

export function getHasPolicyVotePending(macro: MacroState | null): boolean {
    return (macro?.pendingPolicyQuestions?.some((pq) => !pq.resolved) ?? false);
}

/**
 * True when there are pending proposals (deals being negotiated).
 * Game time is paused in this state so all players can respond.
 */
export function getHasDealPending(
    gameState: { proposals?: Map<string, { status: string }> | Record<string, { status: string }> } | null
): boolean {
    const props = gameState?.proposals;
    if (!props) return false;
    const map = props instanceof Map ? props : new Map(Object.entries(props ?? {}));
    for (const p of map.values()) {
        if (p.status === 'pending') return true;
    }
    return false;
}

export function getEarliestPolicyDeadlineAt(macro: MacroState | null): number | null {
    const m = macro?.pendingPolicyQuestions;
    if (!m?.length) return null;
    let earliest: number | null = null;
    for (const pq of m) {
        if (pq.resolved || pq.voteDeadlineAt == null) continue;
        if (earliest == null || pq.voteDeadlineAt < earliest) earliest = pq.voteDeadlineAt;
    }
    return earliest;
}
