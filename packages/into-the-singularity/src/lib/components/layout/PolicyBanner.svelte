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
        onOpenPolicyModal: () => void;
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
    <div class="bg-cyan-900/80 border-b border-cyan-600/50 px-3 py-1.5 flex flex-col gap-2">
        {#if hasDealPending}
            <div class="flex items-center justify-between gap-4 flex-wrap">
                <p class="text-cyan-100 text-sm">Time is paused while a deal is being proposed or negotiated.</p>
                {#if onOpenDeals}
                    <button
                        type="button"
                        class="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded font-medium text-sm shrink-0"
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
                    <p class="text-cyan-100 text-sm">
                        Time is paused pending the policy decision vote.
                        {#if bannerCountdownLabel}
                            Time resumes in <strong>{bannerCountdownLabel}</strong>.
                        {/if}
                    </p>
                {:else}
                    <p class="text-cyan-100 text-sm">
                        Time is paused until all human players vote on the policy decision.
                        {#if bannerCountdownLabel}
                            Next deadline <strong>{bannerCountdownLabel}</strong>.
                        {/if}
                    </p>
                {/if}
                {#if canViewPolicy && !showPolicyModal}
                    <button
                        type="button"
                        class="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded font-medium text-sm shrink-0"
                        onclick={onOpenPolicyModal}
                    >
                        {hasPolicyQuestionToVoteOn ? 'Vote now' : 'View policy'}
                    </button>
                {/if}
            </div>
        {/if}
    </div>
{/if}
