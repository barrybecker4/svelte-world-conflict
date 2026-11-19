/**
 * Centralized policy modal orchestration for `GameView.svelte`.
 *
 * Responsibilities:
 *  - Resolve which pending policy question is shown in the banner / modal.
 *  - Latch the in-flight question while a vote HTTP request is pending so the dialog
 *    does not flash closed when a tick replaces macro state mid-request.
 *  - Maintain `showPolicyModal`, the prompted-question set, and the deadline countdown.
 *  - Auto-close the dialog when there is no more question to vote on, with a short
 *    delayed retry to ride out tick races where the next question lands on the next tick.
 */

import { get } from 'svelte/store';
import type { Company, GameState, MacroState, PendingPolicyQuestion } from '#lib/game/types.js';
import {
    getEarliestPolicyDeadlineAt,
    getFirstUnresolvedPendingPolicyQuestion,
    getPendingPolicyQuestion,
    hasPendingPolicyAwaitingActiveHumanVote,
    formatPolicyCountdown
} from '#lib/composables/policy/policyBanner.js';
import { setupPolicyCountdownTick } from '#lib/composables/policy/policyCountdown.js';
import {
    resolveDisplayPolicyQuestion,
    resolveModalDisplayQuestion,
    resolvePendingPolicyQuestion
} from '#lib/composables/policy/policyModalResolution.js';
import { gameState, macroState, currentCompany } from '#lib/stores/gameState.js';

const NO_QUESTION_RETRY_DELAY_MS = 600;

export interface PolicyModalContext {
    /** Reactive accessors. Must come from `$derived` / store auto-subscription so reads are tracked. */
    getMacro: () => MacroState | null;
    getGameState: () => GameState | null;
    getCompany: () => Company | null;
    getPlayerId: () => string | null;
    getHumanPlayerIds: () => Set<string>;
    isSpectator: () => boolean;
    /** Fetch latest server snapshot before opening the modal (avoids a stale repeat question). */
    requestImmediateRefresh: () => Promise<void>;
}

export function createPolicyModalState(ctx: PolicyModalContext) {
    let showPolicyModal = $state(false);
    let policyVoteInFlight = $state(false);
    let policyVoteModalQuestion = $state<PendingPolicyQuestion | null>(null);
    let policyQuestionsPrompted = $state<Set<string>>(new Set());
    let policyCountdownNow = $state(0);

    const macro = $derived(ctx.getMacro());
    const gameStateData = $derived(ctx.getGameState());
    const company = $derived(ctx.getCompany());
    const playerId = $derived(ctx.getPlayerId());
    const humanPlayerIds = $derived(ctx.getHumanPlayerIds());
    const isSpectator = $derived(ctx.isSpectator());

    const pendingPolicyQuestion = $derived(
        resolvePendingPolicyQuestion({
            macro,
            gameState: gameStateData,
            company,
            playerId,
            humanPlayerIds
        })
    );

    const displayPolicyQuestion = $derived(
        resolveDisplayPolicyQuestion({
            macro,
            gameState: gameStateData,
            company,
            playerId,
            humanPlayerIds
        })
    );

    const modalDisplayQuestion = $derived(
        resolveModalDisplayQuestion({
            voteInFlight: policyVoteInFlight,
            latchedQuestion: policyVoteModalQuestion,
            displayQuestion: displayPolicyQuestion
        })
    );

    const hasPolicyVotePending = $derived(
        hasPendingPolicyAwaitingActiveHumanVote(macro, gameStateData, humanPlayerIds)
    );

    const earliestPolicyDeadlineAt = $derived(getEarliestPolicyDeadlineAt(macro));

    const bannerCountdownLabel = $derived.by(() => {
        const at = earliestPolicyDeadlineAt;
        if (at == null) return null;
        return formatPolicyCountdown(at, policyCountdownNow || Date.now());
    });

    const showPolicyActionButton = $derived(!isSpectator && !!displayPolicyQuestion);

    /** Tick `policyCountdownNow` while a deadline is set so banner countdown updates. */
    $effect(() => setupPolicyCountdownTick(earliestPolicyDeadlineAt, n => (policyCountdownNow = n)));

    /** Close the dialog as soon as there is nothing left to show (solo after vote, tick catch-up). */
    $effect(() => {
        if (showPolicyModal && !policyVoteInFlight && !modalDisplayQuestion) {
            showPolicyModal = false;
        }
    });

    /**
     * If the modal is open with no question (between ticks while a question is replaced), wait briefly
     * for the next tick to deliver the new row before closing. Stays event-driven; avoids flashing blank.
     */
    $effect(() => {
        if (!showPolicyModal) return;
        if (modalDisplayQuestion) return;
        if (!hasPolicyVotePending) {
            showPolicyModal = false;
            return;
        }
        const timeoutId = setTimeout(() => {
            const state = get(gameState);
            const comp = get(currentCompany);
            const macroNow = state?.macro ?? null;
            const humans = ctx.getHumanPlayerIds();
            const stillPending = hasPendingPolicyAwaitingActiveHumanVote(macroNow, state, humans);
            if (!stillPending) {
                showPolicyModal = false;
                return;
            }
            const pid = ctx.getPlayerId();
            const q =
                getPendingPolicyQuestion(macroNow, pid, comp?.status === 'active') ??
                getFirstUnresolvedPendingPolicyQuestion(macroNow, pid, comp?.status === 'active');
            if (!q) showPolicyModal = false;
        }, NO_QUESTION_RETRY_DELAY_MS);
        return () => clearTimeout(timeoutId);
    });

    /** Spectator never votes; ensure the dialog cannot stay up. */
    $effect(() => {
        if (isSpectator) showPolicyModal = false;
    });

    /**
     * Auto-open the modal when this player has an unvoted pending question.
     * Once per question id (same spirit as seenIncomingProposalIds for deals).
     */
    $effect(() => {
        if (isSpectator) return;
        if (showPolicyModal || policyVoteInFlight) return;
        const q = pendingPolicyQuestion;
        const qid = q?.question?.id;
        if (!qid || policyQuestionsPrompted.has(qid)) return;
        markQuestionPrompted(qid);
        void openModal();
    });

    function markQuestionPrompted(questionId: string): void {
        policyQuestionsPrompted = new Set(policyQuestionsPrompted).add(questionId);
    }

    function hasPromptedQuestion(questionId: string): boolean {
        return policyQuestionsPrompted.has(questionId);
    }

    /** Pull latest macro from server before opening — avoids showing a stale "repeat" question after vote/tick races. */
    async function openModal(): Promise<void> {
        await ctx.requestImmediateRefresh();
        const macroNow = get(macroState);
        const comp = get(currentCompany);
        const state = get(gameState);
        const pid = ctx.getPlayerId();
        const humans = ctx.getHumanPlayerIds();
        if (!macroNow || !pid || comp?.status !== 'active') {
            showPolicyModal = false;
            return;
        }
        const q =
            getPendingPolicyQuestion(macroNow, pid, true) ??
            (hasPendingPolicyAwaitingActiveHumanVote(macroNow, state, humans)
                ? getFirstUnresolvedPendingPolicyQuestion(macroNow, pid, true)
                : null);
        if (q?.question?.id && !policyQuestionsPrompted.has(q.question.id)) {
            markQuestionPrompted(q.question.id);
        }
        if (!q) {
            showPolicyModal = false;
            return;
        }
        showPolicyModal = true;
    }

    function closeModal(): void {
        showPolicyModal = false;
    }

    function beginVote(latch: PendingPolicyQuestion | null): void {
        policyVoteModalQuestion = latch;
        policyVoteInFlight = true;
    }

    function endVote(): void {
        policyVoteInFlight = false;
        policyVoteModalQuestion = null;
    }

    return {
        get showModal() {
            return showPolicyModal;
        },
        set showModal(value: boolean) {
            showPolicyModal = value;
        },
        get voteInFlight() {
            return policyVoteInFlight;
        },
        get pendingQuestion() {
            return pendingPolicyQuestion;
        },
        get displayQuestion() {
            return displayPolicyQuestion;
        },
        get modalDisplayQuestion() {
            return modalDisplayQuestion;
        },
        get hasPolicyVotePending() {
            return hasPolicyVotePending;
        },
        get earliestDeadlineAt() {
            return earliestPolicyDeadlineAt;
        },
        get bannerCountdownLabel() {
            return bannerCountdownLabel;
        },
        get showPolicyActionButton() {
            return showPolicyActionButton;
        },
        markQuestionPrompted,
        hasPromptedQuestion,
        openModal,
        closeModal,
        beginVote,
        endVote
    };
}

export type PolicyModalState = ReturnType<typeof createPolicyModalState>;
