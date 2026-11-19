/**
 * Policy slice for action-sync presentation deltas (ADR 0009).
 * Clients only receive tick/date/event deltas by default; policy votes need
 * pending rows and pause flags or the cyan banner never appears until HTTP refresh.
 */

import type { GameState, GameStateData, PlayerRecord } from '#lib/game/types.js';
import type { SingularityActionPresentation } from '#lib/game/actions/types.js';
import { getActiveHumanPlayerIds, hasUnvotedPendingPolicy } from '#lib/game/policy/policyQueue.js';
import { mapToObject } from '#lib/game/utils/serializationUtils.js';

export type PolicySyncPresentation = Pick<
    SingularityActionPresentation,
    'policyPauseForHumanVotes' | 'pendingPolicyQuestions' | 'policyDecisions'
>;

function serializePendingPolicyQuestions(
    macro: GameState['macro']
): NonNullable<GameStateData['macro']>['pendingPolicyQuestions'] {
    return (macro.pendingPolicyQuestions || []).map(pq => ({
        ...pq,
        votes: pq.votes ? mapToObject(pq.votes) : {}
    })) as unknown as NonNullable<GameStateData['macro']>['pendingPolicyQuestions'];
}

/** Build policy fields to attach to advanceSimulation presentation when votes are active or just resolved. */
export function buildPolicySyncPresentation(
    state: GameState,
    players: PlayerRecord[],
    policyResolved: boolean
): PolicySyncPresentation {
    const macro = state.macro;
    if (!macro) return {};

    const humanIds = new Set(players.filter(p => !p.isAI).map(p => p.playerId));
    const activeHumanIds = getActiveHumanPlayerIds(state, humanIds);
    const pauseForVotes = hasUnvotedPendingPolicy(macro, activeHumanIds);
    const hasUnresolvedRows = (macro.pendingPolicyQuestions ?? []).some(pq => {
        if (pq.resolved) return false;
        const qid = pq.question?.id;
        if (qid != null && macro.policyDecisions?.has(qid)) return false;
        return true;
    });

    // Explicitly clear stale pending rows on clients when the server has none left; omitting policy
    // fields on ticks left the cyan banner up after all humans voted (2-player wealth_taxes stall).
    if (!policyResolved && !pauseForVotes && !hasUnresolvedRows) {
        return {
            policyPauseForHumanVotes: false,
            pendingPolicyQuestions: []
        };
    }

    return {
        policyPauseForHumanVotes: pauseForVotes,
        pendingPolicyQuestions: serializePendingPolicyQuestions(macro),
        policyDecisions: (macro.policyDecisions
            ? mapToObject(macro.policyDecisions)
            : {}) as unknown as PolicySyncPresentation['policyDecisions']
    };
}

/** Policy slice for immediate WS sync after `policy_vote` (other clients do not get HTTP body). */
export function buildPolicySyncPresentationAfterVote(
    state: GameState,
    players: PlayerRecord[]
): PolicySyncPresentation {
    const humanIds = new Set(players.filter(p => !p.isAI).map(p => p.playerId));
    const activeHumanIds = getActiveHumanPlayerIds(state, humanIds);
    const macro = state.macro;
    const pauseForVotes = hasUnvotedPendingPolicy(macro, activeHumanIds);
    const hasUnresolvedRows = (macro.pendingPolicyQuestions ?? []).some(pq => {
        if (pq.resolved) return false;
        const qid = pq.question?.id;
        if (qid != null && macro.policyDecisions?.has(qid)) return false;
        return true;
    });
    const policyResolved = !pauseForVotes && !hasUnresolvedRows;
    return buildPolicySyncPresentation(state, players, policyResolved);
}

/** Apply policy presentation deltas onto wire-format game state (SingularitySyncClient). */
export function applyPolicySyncPresentationToData(
    state: GameStateData,
    presentation: SingularityActionPresentation
): void {
    const hasPolicy =
        presentation.policyPauseForHumanVotes !== undefined ||
        presentation.pendingPolicyQuestions !== undefined ||
        presentation.policyDecisions !== undefined;
    if (!hasPolicy) return;

    const macro = (state.macro ?? {}) as GameStateData['macro'];
    state.macro = macro;

    if (presentation.policyPauseForHumanVotes !== undefined) {
        macro.policyPauseForHumanVotes = presentation.policyPauseForHumanVotes;
    }
    if (presentation.pendingPolicyQuestions !== undefined) {
        macro.pendingPolicyQuestions = presentation.pendingPolicyQuestions as unknown as NonNullable<
            GameStateData['macro']
        >['pendingPolicyQuestions'];
    }
    if (presentation.policyDecisions !== undefined) {
        macro.policyDecisions = presentation.policyDecisions as unknown as NonNullable<
            GameStateData['macro']
        >['policyDecisions'];
    }
}
