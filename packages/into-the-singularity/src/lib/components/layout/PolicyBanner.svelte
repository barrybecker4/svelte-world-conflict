<script lang="ts">
    interface Props {
        hasPolicyVotePending: boolean;
        bannerCountdownLabel: string | null;
        showPolicyModal: boolean;
        onOpenPolicyModal: () => void;
    }

    let {
        hasPolicyVotePending,
        bannerCountdownLabel,
        showPolicyModal,
        onOpenPolicyModal
    }: Props = $props();
</script>

{#if hasPolicyVotePending}
    <div class="bg-cyan-900/80 border-b border-cyan-600/50 px-4 py-2 flex items-center justify-between gap-4 flex-wrap">
        <p class="text-cyan-100 text-sm">
            Time is paused pending the policy decision vote.
            {#if bannerCountdownLabel}
                Time resumes in <strong>{bannerCountdownLabel}</strong>.
            {/if}
        </p>
        {#if !showPolicyModal}
            <button
                type="button"
                class="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded font-medium text-sm"
                onclick={onOpenPolicyModal}
            >
                Vote now
            </button>
        {/if}
    </div>
{/if}
