<script lang="ts">
    interface Props {
        showAwayBanner: boolean;
        awayPlayerName: string | null;
        haveIVotedToBoot: boolean;
        isSendingBootVote: boolean;
        onBootVote: () => void;
    }

    let {
        showAwayBanner,
        awayPlayerName,
        haveIVotedToBoot,
        isSendingBootVote,
        onBootVote
    }: Props = $props();
</script>

{#if showAwayBanner}
    <div class="bg-amber-900/80 border-b border-amber-600/50 px-3 py-1.5 flex items-center justify-between gap-4 flex-wrap">
        <p class="text-amber-100 text-sm">
            Time stopped because <strong>{awayPlayerName}</strong> left. Do you want to vote to boot them?
        </p>
        {#if haveIVotedToBoot}
            <span class="text-amber-200 text-sm">You voted to boot. Waiting for others.</span>
        {:else}
            <button
                type="button"
                class="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded font-medium text-sm disabled:opacity-50"
                disabled={isSendingBootVote}
                onclick={onBootVote}
            >
                {isSendingBootVote ? 'Sending...' : 'Vote to boot'}
            </button>
        {/if}
    </div>
{/if}
