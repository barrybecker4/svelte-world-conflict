<script lang="ts">
    import InviteLinkButton from './InviteLinkButton.svelte';

    interface Props {
        openSlotsCount: number;
        gameId: string;
        /** When set, used instead of the default waiting message */
        waitingText?: string;
    }

    let { openSlotsCount, gameId, waitingText }: Props = $props();
</script>

{#if openSlotsCount > 0}
    <div class="status-row">
        <span class="status-text">
            {#if waitingText}
                {waitingText}
            {:else}
                Waiting for <strong>{openSlotsCount} more {openSlotsCount === 1 ? 'player' : 'players'}</strong> — share the
                link:
            {/if}
        </span>
        <InviteLinkButton {gameId} label="Copy link" size="sm" variant="secondary" />
    </div>
{:else}
    <p class="status-ready">All players ready</p>
{/if}

<style>
    .status-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        background: rgba(30, 41, 59, 0.4);
        border: 1px solid var(--border-medium);
        border-radius: 10px;
        padding: 0.875rem 1.1rem;
    }

    .status-text {
        font-size: 0.825rem;
        color: var(--text-secondary);
    }

    .status-text strong {
        color: var(--text-primary);
        font-weight: 600;
    }

    .status-ready {
        font-size: 1rem;
        font-weight: 600;
        color: var(--color-success);
        text-align: center;
        margin: 0;
    }
</style>
