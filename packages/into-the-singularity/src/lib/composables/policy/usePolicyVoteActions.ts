/**
 * Policy-vote HTTP flow extracted from `GameView.svelte`: submits a vote, reconciles the
 * optimistic local state with the server response, and decides whether to chain into the
 * next unvoted question.
 */
import { get } from 'svelte/store';
import { gameState, currentCompany, macroState, updateGameState } from '$lib/stores/gameState';
import { registerLocalPolicyVoteAck, clearLocalPolicyVoteAck } from '$lib/stores/mergePendingPolicyVotes';
import { ensureVotesMap } from '$lib/game/utils/policyShape';
import { fetchWithConflictRetry } from '$lib/utils/fetchWithConflictRetry';
import {
    parsePolicyVoteResponse,
    getNextUnvotedPolicyQuestion as getNextUnvotedPolicyQuestionFromLib
} from '$lib/client/policyVoteHandler';
import { setOnboardingProgress } from '$lib/client/feedback/onboardingProgress';
import { audioSystem, SOUNDS, playSoundSafe } from '$lib/client/audio';
import { logger } from 'multiplayer-framework/shared';
import type { GameStateData, PendingPolicyQuestion, PlayerRecord } from '$lib/game/types';
import type { PolicyModalState } from './usePolicyModalState.svelte';

export interface PolicyVoteActionsDeps {
    getGameId(): string | null;
    getPlayerId(): string | null;
    isSpectator(): boolean;
    getPolicyModal(): PolicyModalState;
    requestImmediateRefresh(): void;
    /** Applies a fresh game-state snapshot returned by the vote endpoint. */
    handleGameUpdate(
        gameStateDataUpdate: GameStateData,
        gameRecord?: undefined,
        syncMeta?: { lastUpdateAt?: number; forceApply?: boolean; players?: PlayerRecord[] }
    ): void;
}

export function usePolicyVoteActions(deps: PolicyVoteActionsDeps) {
    function applyOptimisticPolicyVote(
        questionId: string,
        pid: string,
        vote: 'yes' | 'no',
        lobbyDollars: number
    ) {
        const state = get(gameState);
        if (!state?.macro?.pendingPolicyQuestions) return;
        const pq = state.macro.pendingPolicyQuestions.find(
            (p) => p.question.id === questionId && !p.resolved
        );
        if (!pq) return;
        ensureVotesMap(pq).set(pid, { vote, lobbyDollars });
        updateGameState(state, pid, deps.getGameId() ?? undefined);
    }

    function getNextUnvotedPolicyQuestion(): PendingPolicyQuestion | null {
        const state = get(gameState);
        const comp = get(currentCompany);
        return getNextUnvotedPolicyQuestionFromLib(
            state?.macro?.pendingPolicyQuestions,
            deps.getPlayerId(),
            comp?.status,
            state?.macro?.policyDecisions
        );
    }

    function markPolicyQuestionResolvedOptimistically(questionId: string) {
        const state = get(gameState);
        if (!state?.macro?.pendingPolicyQuestions) return;
        const pq = state.macro.pendingPolicyQuestions.find((p) => p.question.id === questionId);
        if (!pq) return;
        pq.resolved = true;
        updateGameState(state, deps.getPlayerId() ?? undefined, deps.getGameId() ?? undefined);
    }

    async function handlePolicyVote(questionId: string, vote: 'yes' | 'no', lobbyDollars: number) {
        const gameId = deps.getGameId();
        const playerId = deps.getPlayerId();
        const policyModal = deps.getPolicyModal();
        if (deps.isSpectator() || !gameId || !playerId || policyModal.voteInFlight) return;
        registerLocalPolicyVoteAck(gameId, playerId, questionId, vote, lobbyDollars);
        const macroAtVote = get(macroState);
        const latched =
            macroAtVote?.pendingPolicyQuestions?.find((p) => p.question.id === questionId && !p.resolved) ??
            null;
        policyModal.beginVote(latched);
        try {
            const response = await fetchWithConflictRetry(
                `/api/game/${gameId}/action`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'policy_vote',
                        playerId,
                        data: { questionId, vote, lobbyDollars }
                    })
                },
                { maxRetries: 3 }
            );
            const jsonPayload = (await response.json().catch(() => ({}))) as {
                error?: string;
                gameState?: GameStateData;
                lastUpdateAt?: number;
                players?: PlayerRecord[];
            };
            const parsed = parsePolicyVoteResponse(response, jsonPayload);
            if (parsed.kind === 'already_voted' || parsed.kind === 'not_found_resolved') {
                policyModal.closeModal();
                policyModal.markQuestionPrompted(questionId);
                if (gameId) setOnboardingProgress(gameId, { hasCompletedFirstPolicyVote: true });
                if (parsed.kind === 'already_voted') {
                    applyOptimisticPolicyVote(questionId, playerId, vote, lobbyDollars);
                } else {
                    markPolicyQuestionResolvedOptimistically(questionId);
                }
                playSoundSafe(audioSystem, SOUNDS.POLICY_VOTE);
                deps.requestImmediateRefresh();
                return;
            }
            if (parsed.kind === 'error') {
                clearLocalPolicyVoteAck(gameId, playerId, questionId);
                deps.requestImmediateRefresh();
                alert(parsed.message ?? 'Failed to submit vote');
                return;
            }
            policyModal.closeModal();
            policyModal.markQuestionPrompted(questionId);
            if (gameId) setOnboardingProgress(gameId, { hasCompletedFirstPolicyVote: true });
            applyOptimisticPolicyVote(questionId, playerId, vote, lobbyDollars);
            // Before handleGameUpdate so feedback runs even if store merge throws.
            playSoundSafe(audioSystem, SOUNDS.POLICY_VOTE);
            if (parsed.gameState) {
                deps.handleGameUpdate(parsed.gameState, undefined, {
                    lastUpdateAt: parsed.lastUpdateAt,
                    forceApply: true,
                    players: parsed.players
                });
            } else {
                deps.requestImmediateRefresh();
            }
            const next = getNextUnvotedPolicyQuestion();
            if (next && next.question.id !== questionId) {
                policyModal.showModal = true;
            }
        } catch (error: unknown) {
            if (gameId && playerId) {
                clearLocalPolicyVoteAck(gameId, playerId, questionId);
            }
            logger.error('[GameView] Failed to submit policy vote:', error);
            alert(error instanceof Error ? error.message : 'Failed to submit vote');
        } finally {
            policyModal.endVote();
        }
    }

    return { handlePolicyVote, getNextUnvotedPolicyQuestion };
}
