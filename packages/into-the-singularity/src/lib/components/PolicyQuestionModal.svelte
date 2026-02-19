<script lang="ts">
    import type { PendingPolicyQuestion, MacroState } from '$lib/game/types';
    import { formatGameDate } from '$lib/stores/gameState';
    import { formatCompactCurrency } from '$lib/utils/compactNumberFormatting';
    import { getPolicyImagePath } from '$lib/game/policy/policyImages';

    let {
        pendingQuestion = null,
        companyCash = 0,
        playerId = '',
        macro = null,
        formatCurrency = null,
        onVote = () => {},
        onClose = () => {}
    }: {
        pendingQuestion: PendingPolicyQuestion | null;
        companyCash: number;
        playerId: string;
        macro?: MacroState | null;
        formatCurrency?: ((amount: number) => string) | null;
        onVote: (questionId: string, vote: 'yes' | 'no', lobbyDollars: number) => void;
        onClose: () => void;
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

    $effect(() => {
        const id = pendingQuestion?.question.id;
        if (id != null) policyImageLoadFailed = false;
    });

    $effect(() => {
        const pq = pendingQuestion;
        const deadline = pq?.voteDeadlineAt;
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
        const at = pendingQuestion?.voteDeadlineAt;
        if (at == null) return null;
        return formatCountdown(at, countdownNow || Date.now());
    });

    const hasVoted = $derived(
        pendingQuestion &&
        (pendingQuestion.votes instanceof Map
            ? pendingQuestion.votes.has(playerId)
            : playerId in (pendingQuestion.votes || {}))
    );

    const maxLobby = $derived(Math.min(Math.floor(companyCash * 0.5), 10_000_000));
    const lobbyStep = $derived(maxLobby > 0 ? Math.max(1, Math.min(maxLobby, Math.max(1_000, Math.floor(maxLobby / 100)))) : 1);
    const lobbyError = $derived(
        lobbyDollars > maxLobby ? 'Cannot exceed 50% of available funds' :
        lobbyDollars < 0 ? 'Must be non-negative' : null
    );


    function handleSubmit() {
        if (!pendingQuestion || !selectedVote) return;
        if (lobbyError) return;
        onVote(pendingQuestion.question.id, selectedVote, Math.max(0, lobbyDollars));
        onClose();
    }

    function handleClose() {
        selectedVote = null;
        lobbyDollars = 0;
        onClose();
    }
</script>

{#if pendingQuestion}
    <div
        class="fixed inset-0 bg-black/45 backdrop-none-sm flex items-center justify-center z-50"
        onclick={handleClose}
        onkeydown={(e) => e.key === 'Escape' && handleClose()}
        role="button"
        tabindex="0"
        aria-label="Close dialog"
    >
        <div
            class="bg-gray-800 rounded-lg p-6 max-w-2xl w-full mx-4 border border-gray-600"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="policy-question-title"
            tabindex="0"
        >
            <div class="flex items-center justify-between mb-4">
                <h2 id="policy-question-title" class="text-xl font-bold text-cyan-400">
                    {pendingQuestion.question.questionText}
                </h2>
                <button
                    onclick={handleClose}
                    class="text-gray-400 hover:text-white text-2xl"
                >
                    x
                </button>
            </div>

            <div class="space-y-4">
                {#if !policyImageLoadFailed}
                    <div class="w-full max-h-80 rounded-lg overflow-hidden bg-gray-700">
                        <img
                            src={getPolicyImagePath(pendingQuestion.question.id)}
                            alt={pendingQuestion.question.consequenceYes || pendingQuestion.question.questionText}
                            class="w-full h-80 object-cover object-center"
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
                {:else}
                    <div class="space-y-4">
                        <div class="flex gap-4">
                            <button
                                class="px-6 py-2 rounded {selectedVote === 'yes' ? 'bg-green-600' : 'bg-gray-600'} hover:bg-green-700"
                                onclick={() => selectedVote = 'yes'}
                            >
                                Yes
                            </button>
                            <button
                                class="px-6 py-2 rounded {selectedVote === 'no' ? 'bg-red-600' : 'bg-gray-600'} hover:bg-red-700"
                                onclick={() => selectedVote = 'no'}
                            >
                                No
                            </button>
                        </div>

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
                                oninput={(e) => { lobbyDollars = Math.min(maxLobby, parseInt((e.target as HTMLInputElement).value, 10) || 0); }}
                                class="w-full cursor-pointer"
                            />
                            {#if lobbyError}
                                <p class="text-red-400 text-sm mt-1">{lobbyError}</p>
                            {/if}
                        </div>

                        <div class="flex justify-end gap-2">
                            <button
                                class="px-4 py-2 bg-gray-600 rounded hover:bg-gray-500"
                                onclick={handleClose}
                            >
                                Close
                            </button>
                            <button
                                class="px-4 py-2 bg-cyan-600 rounded hover:bg-cyan-500 disabled:opacity-50"
                                disabled={!selectedVote || !!lobbyError}
                                onclick={handleSubmit}
                            >
                                Submit Vote
                            </button>
                        </div>
                    </div>
                {/if}
            </div>
        </div>
    </div>
{/if}
