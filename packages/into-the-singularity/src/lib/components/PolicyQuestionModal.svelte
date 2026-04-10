<script lang="ts">
    import type { PendingPolicyQuestion, MacroState, GameState } from '$lib/game/types';
    import { formatGameDate } from '$lib/stores/gameState';
    import {
        getPolicyForecastMeterState,
        committedVotesExceptPlayer,
        getForecastProbabilityForVotes
    } from '$lib/game/policy/policyForecast';
    import { formatCompactCurrency, getCompactNumberTooltip } from '$lib/utils/compactNumberFormatting';
    import { getPolicyImagePath } from '$lib/game/policy/policyImages';
    import { getMaxLobbyDollars, getLobbySliderStep } from '$lib/game/policy/maxLobby';
    import { speak, cancel } from 'multiplayer-framework/shared';
    import { audioSystem } from '$lib/client/audio';
    import { MetricTooltip } from 'shared-ui';
    import { buildPolicyBranchPreview, type PolicyBranchPreview } from '$lib/game/policy/policyEffectPreview';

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
        /** When set with pendingQuestion, drives the yes-probability forecast meter. */
        forecastGameState = null as GameState | null,
        forecastHumanPlayerIds = [] as string[],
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
        forecastGameState?: GameState | null;
        forecastHumanPlayerIds?: string[];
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
    /** Collapsed by default so the dialog stays compact; holds timer, model effects, lobby, forecasts. */
    let policyDetailsOpen = $state(false);

    $effect(() => {
        const id = effectQuestionId;
        if (id != null) policyImageLoadFailed = false;
    });

    $effect(() => {
        void effectQuestionId;
        policyDetailsOpen = false;
    });

    $effect(() => {
        if (!effectQuestionId) lastSpokenQuestionId = null;
    });

    $effect(() => {
        const questionId = effectQuestionId;
        const text = effectQuestionSpeakText ?? '';
        if (!questionId || !text.trim() || !audioSystem.getIsEnabled()) return;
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

    const maxLobby = $derived(getMaxLobbyDollars(companyCash));
    const lobbyStep = $derived(
        getLobbySliderStep(maxLobby, macro?.monetaryStandard === 'bitcoin' ? 'bitcoin' : 'fiat')
    );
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

    const policyEffectPreviews = $derived.by(() => {
        const q = pendingQuestion?.question;
        if (!q) return null;
        return {
            yes: buildPolicyBranchPreview(q, 'yes'),
            no: buildPolicyBranchPreview(q, 'no')
        };
    });

    function policyPreviewLineCount(p: PolicyBranchPreview): number {
        return p.effectLines.length + p.tamLines.length + p.flavorLines.length + p.specialLines.length;
    }

    const forecastMeter = $derived.by(() => {
        const pq = pendingQuestion;
        const gs = forecastGameState;
        const ids = forecastHumanPlayerIds;
        if (!pq || !gs || !ids.length) return null;
        return getPolicyForecastMeterState(gs, pq, new Set(ids));
    });

    /** Lobby dollars used for previews (capped like an actual submit). */
    const previewLobbyDollars = $derived(Math.max(0, Math.min(lobbyDollars, maxLobby)));

    /**
     * If you vote Yes vs No with preview lobby, each branch’s outcome probability.
     * Merges other players’ committed votes from state.
     */
    const dualVoteForecast = $derived.by(() => {
        if (hasVoted) return null;
        const pq = pendingQuestion;
        const gs = forecastGameState;
        const ids = forecastHumanPlayerIds;
        const pid = playerId;
        if (!pq || !gs || !pid || !ids.length) return null;
        const idSet = new Set(ids);
        const base = pq.question.baseProbability;
        const lobby = previewLobbyDollars;
        const others = committedVotesExceptPlayer(pq, pid);
        const votesYes = new Map(others);
        votesYes.set(pid, { vote: 'yes', lobbyDollars: lobby });
        const votesNo = new Map(others);
        votesNo.set(pid, { vote: 'no', lobbyDollars: lobby });
        const pYesIfYouVoteYes = getForecastProbabilityForVotes(gs, base, votesYes, idSet);
        const pYesIfYouVoteNo = getForecastProbabilityForVotes(gs, base, votesNo, idSet);
        const pNoIfYouVoteNo = 1 - pYesIfYouVoteNo;
        const meter = getPolicyForecastMeterState(gs, pq, idSet);
        return {
            pYesIfYouVoteYes,
            pNoIfYouVoteNo,
            base,
            activeVoterCount: meter.activeVoterCount,
            submittedActiveVoteCount: meter.submittedActiveVoteCount
        };
    });

    function forecastBarFillPercent(forecast: number): number {
        const clamped = Math.max(0.01, Math.min(0.99, forecast));
        return ((clamped - 0.01) / 0.98) * 100;
    }

    function formatPct(p: number): string {
        return `${Math.round(p * 100)}%`;
    }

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

                <details bind:open={policyDetailsOpen} class="group rounded-lg border border-gray-600 bg-gray-900/40">
                    <summary
                        class="cursor-pointer list-none flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium text-gray-200 hover:bg-gray-700/40 rounded-lg select-none [&::-webkit-details-marker]:hidden"
                    >
                        <span>Details</span>
                        <span
                            class="text-gray-500 text-xs transition-transform group-open:rotate-180"
                            aria-hidden="true"
                        >
                            ▼
                        </span>
                    </summary>
                    <div class="px-3 pb-3 pt-1 space-y-4 border-t border-gray-700/80">
                        <p class="text-sm text-gray-500 pt-2">
                            {#if countdownLabel}
                                Remaining time to vote is <strong>{countdownLabel}</strong>
                            {:else}
                                Vote by {formatGameDate(pendingQuestion.deadline)}
                            {/if}
                        </p>

                        {#if policyEffectPreviews && policyPreviewLineCount(policyEffectPreviews.yes) + policyPreviewLineCount(policyEffectPreviews.no) > 0}
                            <div
                                class="rounded-lg border border-gray-600 bg-gray-900/60 px-3 py-3 space-y-3"
                                aria-label="Simulation effects by vote outcome"
                            >
                                <p class="text-xs text-gray-500 leading-snug">
                                    Model effects if this branch wins the vote (macro and tech multipliers; not a forecast
                                    of your firm’s profit).
                                </p>
                                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div class="space-y-2 min-w-0">
                                        <h3 class="text-sm font-semibold text-green-400">If Yes wins</h3>
                                        <ul class="text-xs text-gray-300 space-y-1.5 list-disc pl-4">
                                            {#each policyEffectPreviews.yes.specialLines as line}
                                                <li>{line}</li>
                                            {/each}
                                            {#each policyEffectPreviews.yes.effectLines as line}
                                                <li>{line}</li>
                                            {/each}
                                            {#each policyEffectPreviews.yes.tamLines as line}
                                                <li>{line}</li>
                                            {/each}
                                            {#each policyEffectPreviews.yes.flavorLines as line}
                                                <li class="text-gray-400">{line}</li>
                                            {/each}
                                        </ul>
                                    </div>
                                    <div class="space-y-2 min-w-0">
                                        <h3 class="text-sm font-semibold text-red-400">If No wins</h3>
                                        <ul class="text-xs text-gray-300 space-y-1.5 list-disc pl-4">
                                            {#each policyEffectPreviews.no.specialLines as line}
                                                <li>{line}</li>
                                            {/each}
                                            {#each policyEffectPreviews.no.effectLines as line}
                                                <li>{line}</li>
                                            {/each}
                                            {#each policyEffectPreviews.no.tamLines as line}
                                                <li>{line}</li>
                                            {/each}
                                            {#each policyEffectPreviews.no.flavorLines as line}
                                                <li class="text-gray-400">{line}</li>
                                            {/each}
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        {/if}

                        {#if hasVoted}
                            {#if forecastMeter}
                                <div class="rounded-lg border border-gray-600 bg-gray-900/60 px-3 py-3 space-y-3">
                                    <div class="flex flex-wrap items-baseline justify-between gap-2">
                                        <span class="text-sm font-medium text-gray-200">Committed outcome forecast</span>
                                        <span class="text-sm tabular-nums text-cyan-300">
                                            Base {formatPct(forecastMeter.baseProbability)} → {formatPct(forecastMeter.forecast)} Yes
                                        </span>
                                    </div>
                                    <div
                                        class="h-2.5 w-full rounded-full bg-gray-700 overflow-hidden"
                                        role="meter"
                                        aria-valuemin={1}
                                        aria-valuemax={99}
                                        aria-valuenow={Math.round(forecastMeter.forecast * 100)}
                                        aria-label="Estimated probability of yes outcome from committed votes"
                                    >
                                        <div
                                            class="h-full rounded-full bg-gradient-to-r from-amber-600 to-cyan-500 transition-[width] duration-300 ease-out"
                                            style={`width: ${forecastBarFillPercent(forecastMeter.forecast)}%`}
                                        ></div>
                                    </div>
                                    <p class="text-xs text-gray-500 leading-snug">
                                        {#if forecastMeter.activeVoterCount > 0 && forecastMeter.submittedActiveVoteCount < forecastMeter.activeVoterCount}
                                            Others may still vote; this is the Yes chance if the vote closed now. {forecastMeter.submittedActiveVoteCount}/{forecastMeter.activeVoterCount} active players have voted.
                                        {:else if forecastMeter.activeVoterCount > 0}
                                            All active players have voted; this matches the Yes chance used when the outcome is rolled.
                                        {:else}
                                            Yes chance from submitted votes and lobby spending; vote margins shift odds even with $0 lobby.
                                        {/if}
                                    </p>
                                </div>
                            {/if}
                        {:else}
                            <div>
                                <div class="flex justify-between mb-2">
                                    <label for="lobby-dollars" class="block text-sm text-gray-400">
                                        Lobby amount (optional, max <span
                                            title={getCompactNumberTooltip(maxLobby) ?? undefined}
                                            class="cursor-help border-b border-dotted border-gray-500 border-opacity-60"
                                            >{formatLobbyAmount(maxLobby)}</span
                                        >)
                                    </label>
                                    <span
                                        class="text-sm font-medium tabular-nums text-white"
                                        title={getCompactNumberTooltip(lobbyDollars) ?? undefined}
                                        >{formatLobbyAmount(lobbyDollars)}</span
                                    >
                                </div>
                                <input
                                    id="lobby-dollars"
                                    type="range"
                                    min="0"
                                    max={maxLobby}
                                    step={lobbyStep}
                                    value={lobbyDollars}
                                    disabled={voteSubmitting}
                                    oninput={(e) => {
                                        const v = Number.parseFloat((e.target as HTMLInputElement).value);
                                        lobbyDollars = Math.min(maxLobby, Number.isFinite(v) ? v : 0);
                                    }}
                                    class="w-full cursor-pointer"
                                />
                                {#if lobbyError}
                                    <p class="text-red-400 text-sm mt-1">{lobbyError}</p>
                                {/if}
                            </div>

                            {#if dualVoteForecast}
                                <div class="rounded-lg border border-gray-600 bg-gray-900/60 px-3 py-2.5 space-y-2">
                                    <div
                                        class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 items-center"
                                        aria-label="Forecast if you vote Yes or No using your current lobby amount"
                                    >
                                        <span class="text-sm text-green-400 whitespace-nowrap tabular-nums"
                                            >Vote Yes → {formatPct(dualVoteForecast.pYesIfYouVoteYes)} Yes</span
                                        >
                                        <div
                                            class="h-2 min-w-0 rounded-full bg-gray-700 overflow-hidden"
                                            role="meter"
                                            aria-label="Probability of Yes outcome if you vote Yes"
                                            aria-valuenow={Math.round(dualVoteForecast.pYesIfYouVoteYes * 100)}
                                            aria-valuemin={1}
                                            aria-valuemax={99}
                                        >
                                            <div
                                                class="h-full rounded-full bg-gradient-to-r from-emerald-700 to-cyan-500 transition-[width] duration-300 ease-out"
                                                style={`width: ${forecastBarFillPercent(dualVoteForecast.pYesIfYouVoteYes)}%`}
                                            ></div>
                                        </div>
                                        <span class="text-sm text-red-400 whitespace-nowrap tabular-nums"
                                            >Vote No → {formatPct(dualVoteForecast.pNoIfYouVoteNo)} No</span
                                        >
                                        <div
                                            class="h-2 min-w-0 rounded-full bg-gray-700 overflow-hidden"
                                            role="meter"
                                            aria-label="Probability of No outcome if you vote No"
                                            aria-valuenow={Math.round(dualVoteForecast.pNoIfYouVoteNo * 100)}
                                            aria-valuemin={1}
                                            aria-valuemax={99}
                                        >
                                            <div
                                                class="h-full rounded-full bg-gradient-to-r from-rose-700 to-amber-600 transition-[width] duration-300 ease-out"
                                                style={`width: ${forecastBarFillPercent(dualVoteForecast.pNoIfYouVoteNo)}%`}
                                            ></div>
                                        </div>
                                    </div>
                                    <p class="text-xs text-gray-500 leading-snug">
                                        Base rate {formatPct(dualVoteForecast.base)}. Includes other players’ submitted votes.
                                        {#if dualVoteForecast.activeVoterCount > 0 && dualVoteForecast.submittedActiveVoteCount < dualVoteForecast.activeVoterCount}
                                            {dualVoteForecast.submittedActiveVoteCount}/{dualVoteForecast.activeVoterCount} active players have voted so far.
                                        {/if}
                                        With $0 lobby, each vote still shifts the odds; spending adds extra leverage on top.
                                    </p>
                                </div>
                            {/if}
                        {/if}
                    </div>
                </details>

                {#if hasVoted}
                    <p class="text-green-400 text-sm pt-1">You have already voted on this question.</p>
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
                    <div class="flex justify-end gap-2 pt-2">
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
                {/if}
            </div>
        </div>
    </div>
{/if}
