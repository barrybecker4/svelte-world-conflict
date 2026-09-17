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
        /** Wall-clock deal response countdown (m:ss), when a pending deal pauses time. */
        dealCountdownLabel?: string | null;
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
        dealCountdownLabel = null,
        showPolicyModal,
        onOpenPolicyModal,
        onOpenDeals
    }: Props = $props();

    const hasTimePaused = $derived(hasPolicyVotePending || hasDealPending);
    const policyCountdownUrgent = $derived(
        !!bannerCountdownLabel &&
            (() => {
                const parts = bannerCountdownLabel.split(':');
                if (parts.length !== 2) return false;
                const minutes = Number(parts[0]);
                const seconds = Number(parts[1]);
                if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) return false;
                return minutes * 60 + seconds <= 10;
            })()
    );
</script>

{#if hasTimePaused}
    <div
        class="flex flex-col gap-2 border-b border-cyan-600/50 bg-cyan-900/80 px-3 py-1.5"
        role="status"
        aria-live="polite"
    >
        {#if hasDealPending}
            <div class="flex flex-wrap items-center justify-between gap-4">
                <p class="text-sm text-cyan-100">
                    Time is paused while a deal is being proposed or negotiated.
                    {#if dealCountdownLabel}
                        Auto-expires in
                        <strong class="font-mono tabular-nums text-cyan-50">{dealCountdownLabel}</strong>.
                    {/if}
                </p>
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
            <div class="flex flex-wrap items-center justify-between gap-4">
                {#if hasPolicyQuestionToVoteOn}
                    <p class="text-sm text-cyan-100">
                        Time is paused pending the policy decision vote.
                        {#if bannerCountdownLabel}
                            Time resumes in
                            <strong
                                class="font-mono text-base tabular-nums {policyCountdownUrgent
                                    ? 'text-amber-300'
                                    : 'text-cyan-50'}">{bannerCountdownLabel}</strong
                            >.
                        {/if}
                    </p>
                {:else}
                    <p class="text-sm text-cyan-100">
                        Time is paused until all human players vote on the policy decision.
                        {#if bannerCountdownLabel}
                            Next deadline
                            <strong class="font-mono text-base tabular-nums text-cyan-50"
                                >{bannerCountdownLabel}</strong
                            >.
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
