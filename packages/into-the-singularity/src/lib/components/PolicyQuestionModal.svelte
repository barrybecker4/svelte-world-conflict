<script lang="ts">
    import type { PendingPolicyQuestion, MacroState } from '$lib/game/types';
    import { formatGameDate } from '$lib/stores/gameState';
    import { formatCompactCurrency } from '$lib/utils/compactNumberFormatting';
    import { getPolicyImagePath } from '$lib/game/policy/policyImages';
    import { getMaxLobbyDollars } from '$lib/game/policy/maxLobby';
    import { speak, cancel, speechLikelyRequiresUserGesture } from 'multiplayer-framework/shared';
    import { audioSystem } from '$lib/client/audio';
    import { MetricTooltip } from 'shared-ui';

    let {
        pendingQuestion = null,
        /** Primitives for $effect deps — game ticks replace `pendingQuestion` with a new object each time; without these, effects re-run every tick and can freeze the tab. */
        effectVoteDeadlineAt = undefined as number | null | undefined,
        effectQuestionId = undefined as string | undefined,
        effectQuestionSpeakText = undefined as string | undefined,
        voteSubmitting = false,
        companyCash = 0,
        playerId = '',
        macro = null,
        formatCurrency = null,
        onVote = () => {},
        onDismissReadOnly = () => {}
    }: {
        pendingQuestion: PendingPolicyQuestion | null;
        effectVoteDeadlineAt?: number | null;
        effectQuestionId?: string;
        effectQuestionSpeakText?: string;
        /** True while the policy_vote HTTP request is in flight (prevents double submit). */
        voteSubmitting?: boolean;
        companyCash: number;
        playerId: string;
        macro?: MacroState | null;
        formatCurrency?: ((amount: number) => string) | null;
        onVote: (questionId: string, vote: 'yes' | 'no', lobbyDollars: number) => void;
        /** Only when the dialog shows read-only state (already voted). Voting is mandatory until then. */
        onDismissReadOnly: () => void;
    } = $props();

    const formatLobbyAmount = $derived(
        macro?.monetaryStandard === 'bitcoin' && formatCurrency
            ? formatCurrency
            : (amount: number) => formatCompactCurrency(amount)
    );

    let selectedVote = $state<'yes' | 'no' | null>(null);
    let lobbyDollars = $state(0);
    let countdownNow = $state(0);
    let policyImageLoadFailed = $state(false);
    let lastSpokenQuestionId = $state<string | null>(null);

    const deferPolicySpeechToGesture = speechLikelyRequiresUserGesture();

    $effect(() => {
        const id = effectQuestionId;
        if (id != null) policyImageLoadFailed = false;
    });

    $effect(() => {
        if (!effectQuestionId) lastSpokenQuestionId = null;
    });

    $effect(() => {
        const questionId = effectQuestionId;
        const text = effectQuestionSpeakText ?? '';
        if (!questionId || !text.trim() || !audioSystem.getIsEnabled()) return;
        if (deferPolicySpeechToGesture) return;
        if (lastSpokenQuestionId === questionId) return;
        lastSpokenQuestionId = questionId;
        speak(text, { voicePreset: 'pleasant_female' });
    });

    $effect(() => {
        const deadline = effectVoteDeadlineAt;
        if (deadline == null) return;
        countdownNow = Date.now();
        const id = setInterval(() => {
            countdownNow = Date.now();
        }, 1000);
        return () => clearInterval(id);
    });

    function formatCountdown(deadlineAt: number | undefined, now: number): string | null {
        if (deadlineAt == null) return null;
        const remainingMs = Math.max(0, deadlineAt - now);
        const s = Math.floor(remainingMs / 1000);
        const m = Math.floor(s / 60);
        return `${m}:${(s % 60).toString().padStart(2, '0')}`;
    }

    const countdownLabel = $derived.by(() => {
        const at = effectVoteDeadlineAt ?? pendingQuestion?.voteDeadlineAt;
        if (at == null) return null;
        return formatCountdown(at, countdownNow || Date.now());
    });

    const hasVoted = $derived(
        pendingQuestion &&
        (pendingQuestion.votes instanceof Map
            ? pendingQuestion.votes.has(playerId)
            : playerId in (pendingQuestion.votes || {}))
    );

    function trySpeakPolicyOnUserPointer(e: PointerEvent) {
        if (!deferPolicySpeechToGesture) return;
        if (!e.isPrimary) return;
        const questionId = effectQuestionId;
        const text = effectQuestionSpeakText ?? '';
        if (!questionId || !text.trim() || !audioSystem.getIsEnabled()) return;
        if (lastSpokenQuestionId === questionId) return;
        lastSpokenQuestionId = questionId;
        speak(text, { voicePreset: 'pleasant_female' });
    }

    const maxLobby = $derived(getMaxLobbyDollars(companyCash));
    const lobbyStep = $derived(maxLobby > 0 ? Math.max(1, Math.min(maxLobby, Math.max(1_000, Math.floor(maxLobby / 100)))) : 1);
    const lobbyError = $derived(
        lobbyDollars > maxLobby ? 'Cannot exceed 10% of available funds (rounded to 1 significant digit)' :
        lobbyDollars < 0 ? 'Must be non-negative' : null
    );

    const policyHelpTooltipText = $derived.by(() => {
        const q = pendingQuestion?.question;
        if (!q) return '';
        if (q.helpText) return q.helpText;
        return 'This decision affects the economy and may unlock or block future policy questions and events.';
    });

    function handleSubmit() {
        if (!pendingQuestion || !selectedVote) return;
        if (lobbyError || voteSubmitting) return;
        cancel();
        onVote(pendingQuestion.question.id, selectedVote, Math.max(0, lobbyDollars));
    }

    function dismissReadOnly() {
        cancel();
        selectedVote = null;
        lobbyDollars = 0;
        onDismissReadOnly();
    }

    $effect(() => {
        if (!pendingQuestion || !hasVoted) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') dismissReadOnly();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    });
</script>

{#if pendingQuestion}
    <div
        class="fixed inset-0 z-[2000] bg-black/45 backdrop-none-sm flex items-center justify-center"
        onclick={hasVoted ? dismissReadOnly : undefined}
        onpointerdown={trySpeakPolicyOnUserPointer}
        role="presentation"
    >
        <div
            class="bg-gray-800 rounded-lg p-6 max-w-2xl w-full mx-4 border border-gray-600"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="policy-question-title"
            tabindex="-1"
        >
            <div class="flex items-center gap-2 min-w-0 mb-4">
                <h2 id="policy-question-title" class="text-xl font-bold text-cyan-400">
                    {pendingQuestion.question.questionText}
                </h2>
                <MetricTooltip text={policyHelpTooltipText} placement="bottom" />
            </div>

            <div class="space-y-4">
                {#if !policyImageLoadFailed}
                    <div class="w-full max-h-96 rounded-lg overflow-hidden bg-gray-700">
                        <img
                            src={getPolicyImagePath(effectQuestionId ?? pendingQuestion.question.id)}
                            alt={pendingQuestion.question.consequenceYes || pendingQuestion.question.questionText}
                            class="w-full h-96 object-cover object-center"
                            onerror={() => (policyImageLoadFailed = true)}
                        />
                    </div>
                {/if}

                {#if pendingQuestion.question.consequenceYes || pendingQuestion.question.consequenceNo}
                    <div class="text-sm text-gray-400 space-y-1">
                        <p><strong>If Yes:</strong> {pendingQuestion.question.consequenceYes || '—'}</p>
                        <p><strong>If No:</strong> {pendingQuestion.question.consequenceNo || '—'}</p>
                    </div>
                {/if}

                <p class="text-sm text-gray-500">
                    {#if countdownLabel}
                        Remaining time to vote is <strong>{countdownLabel}</strong>
                    {:else}
                        Vote by {formatGameDate(pendingQuestion.deadline)}
                    {/if}
                </p>

                {#if hasVoted}
                    <p class="text-green-400">You have already voted on this question.</p>
                    <div class="flex justify-end pt-2">
                        <button
                            type="button"
                            class="px-6 py-2 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-medium"
                            onclick={dismissReadOnly}
                        >
                            Close
                        </button>
                    </div>
                {:else}
                    <div class="space-y-4">
                        <div>
                            <div class="flex justify-between mb-2">
                                <label for="lobby-dollars" class="block text-sm text-gray-400">
                                    Lobby amount (optional, max {formatLobbyAmount(maxLobby)})
                                </label>
                                <span class="text-sm font-medium tabular-nums text-white">{formatLobbyAmount(lobbyDollars)}</span>
                            </div>
                            <input
                                id="lobby-dollars"
                                type="range"
                                min="0"
                                max={maxLobby}
                                step={lobbyStep}
                                value={lobbyDollars}
                                disabled={voteSubmitting}
                                oninput={(e) => { lobbyDollars = Math.min(maxLobby, parseInt((e.target as HTMLInputElement).value, 10) || 0); }}
                                class="w-full cursor-pointer"
                            />
                            {#if lobbyError}
                                <p class="text-red-400 text-sm mt-1">{lobbyError}</p>
                            {/if}
                        </div>

                        <div class="flex justify-end gap-2">
                            <button
                                class="px-6 py-2 rounded bg-gray-600 hover:bg-green-700 disabled:opacity-50"
                                disabled={!!lobbyError || voteSubmitting}
                                onclick={() => { selectedVote = 'yes'; handleSubmit(); }}
                            >
                                Yes
                            </button>
                            <button
                                class="px-6 py-2 rounded bg-gray-600 hover:bg-red-700 disabled:opacity-50"
                                disabled={!!lobbyError || voteSubmitting}
                                onclick={() => { selectedVote = 'no'; handleSubmit(); }}
                            >
                                No
                            </button>
                        </div>
                    </div>
                {/if}
            </div>
        </div>
    </div>
{/if}
