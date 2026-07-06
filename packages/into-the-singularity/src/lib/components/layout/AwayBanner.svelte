<script lang="ts">
    interface Props {
        showAwayBanner: boolean;
        awayPlayerName: string | null;
        haveIVotedToBoot: boolean;
        isSendingBootVote: boolean;
        onBootVote: () => void;
    }

    let { showAwayBanner, awayPlayerName, haveIVotedToBoot, isSendingBootVote, onBootVote }: Props = $props();
</script>

{#if showAwayBanner}
    <div
        class="flex flex-wrap items-center justify-between gap-4 border-b border-amber-600/50 bg-amber-900/80 px-3 py-1.5"
    >
        <p class="text-sm text-amber-100">
            Time stopped because <strong>{awayPlayerName}</strong> left. Do you want to vote to boot them?
        </p>
        {#if haveIVotedToBoot}
            <span class="text-sm text-amber-200">You voted to boot. Waiting for others.</span>
        {:else}
            <button
                type="button"
                class="rounded bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-500 disabled:opacity-50"
                disabled={isSendingBootVote}
                onclick={onBootVote}
            >
                {isSendingBootVote ? 'Sending...' : 'Vote to boot'}
            </button>
        {/if}
    </div>
{/if}
