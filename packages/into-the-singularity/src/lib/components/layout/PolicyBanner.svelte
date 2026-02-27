<script lang="ts">
    interface Props {
        hasPolicyVotePending: boolean;
        /** When null, we've voted on all pending questions – don't show Vote now */
        hasPolicyQuestionToVoteOn: boolean;
        hasDealPending?: boolean;
        bannerCountdownLabel: string | null;
        showPolicyModal: boolean;
        onOpenPolicyModal: () => void;
        onOpenDeals?: () => void;
    }

    let {
        hasPolicyVotePending,
        hasPolicyQuestionToVoteOn,
        hasDealPending = false,
        bannerCountdownLabel,
        showPolicyModal,
        onOpenPolicyModal,
        onOpenDeals
    }: Props = $props();

    /** Only show policy banner when there is something for this player to do (vote). Once they've voted on all, hide it. */
    const showPolicySection = $derived(hasPolicyVotePending && hasPolicyQuestionToVoteOn);
    const hasTimePaused = $derived(showPolicySection || hasDealPending);
</script>

{#if hasTimePaused}
    <div class="bg-cyan-900/80 border-b border-cyan-600/50 px-3 py-1.5 flex items-center justify-between gap-4 flex-wrap">
        {#if showPolicySection}
            <p class="text-cyan-100 text-sm">
                Time is paused pending the policy decision vote.
                {#if bannerCountdownLabel}
                    Time resumes in <strong>{bannerCountdownLabel}</strong>.
                {/if}
            </p>
            {#if hasPolicyQuestionToVoteOn && !showPolicyModal}
                <button
                    type="button"
                    class="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded font-medium text-sm"
                    onclick={onOpenPolicyModal}
                >
                    Vote now
                </button>
            {/if}
        {:else if hasDealPending}
            <p class="text-cyan-100 text-sm">Time is paused while a deal is being proposed or negotiated.</p>
            {#if onOpenDeals}
                <button
                    type="button"
                    class="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded font-medium text-sm"
                    onclick={onOpenDeals}
                >
                    View deals
                </button>
            {/if}
        {/if}
    </div>
{/if}
