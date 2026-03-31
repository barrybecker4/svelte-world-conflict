<script lang="ts">
    interface Props {
        /** Any unresolved policy question exists (time may be paused server-side). */
        hasPolicyVotePending: boolean;
        /** This player has at least one pending question they have not voted on. */
        hasPolicyQuestionToVoteOn: boolean;
        /** First unresolved row exists for UI (vote, read-only, or waiting on others). */
        canViewPolicy: boolean;
        hasDealPending?: boolean;
        bannerCountdownLabel: string | null;
        showPolicyModal: boolean;
        onOpenPolicyModal: () => void | Promise<void>;
        onOpenDeals?: () => void;
    }

    let {
        hasPolicyVotePending,
        hasPolicyQuestionToVoteOn,
        canViewPolicy,
        hasDealPending = false,
        bannerCountdownLabel,
        showPolicyModal,
        onOpenPolicyModal,
        onOpenDeals
    }: Props = $props();

    const hasTimePaused = $derived(hasPolicyVotePending || hasDealPending);
</script>

{#if hasTimePaused}
    <div
        class="border-b border-cyan-600/50 bg-cyan-900/80 px-3 py-1.5 flex flex-col gap-2"
        role="status"
        aria-live="polite"
    >
        {#if hasDealPending}
            <div class="flex items-center justify-between gap-4 flex-wrap">
                <p class="text-sm text-cyan-100">Time is paused while a deal is being proposed or negotiated.</p>
                {#if onOpenDeals}
                    <button
                        type="button"
                        class="shrink-0 rounded bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500"
                        onclick={onOpenDeals}
                    >
                        View deals
                    </button>
                {/if}
            </div>
        {/if}
        {#if hasPolicyVotePending}
            <div class="flex items-center justify-between gap-4 flex-wrap">
                {#if hasPolicyQuestionToVoteOn}
                    <p class="text-sm text-cyan-100">
                        Time is paused pending the policy decision vote.
                        {#if bannerCountdownLabel}
                            Time resumes in <strong>{bannerCountdownLabel}</strong>.
                        {/if}
                    </p>
                {:else}
                    <p class="text-sm text-cyan-100">
                        Time is paused until all human players vote on the policy decision.
                        {#if bannerCountdownLabel}
                            Next deadline <strong>{bannerCountdownLabel}</strong>.
                        {/if}
                    </p>
                {/if}
                {#if canViewPolicy && !showPolicyModal}
                    <button
                        type="button"
                        class="shrink-0 rounded bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500"
                        onclick={onOpenPolicyModal}
                    >
                        {hasPolicyQuestionToVoteOn ? 'Vote now' : 'View policy'}
                    </button>
                {/if}
            </div>
        {/if}
    </div>
{/if}
