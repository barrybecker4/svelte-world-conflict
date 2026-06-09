<script lang="ts">
    import InviteLinkButton from './InviteLinkButton.svelte';

    interface Props {
        openSlotsCount: number;
        gameId: string;
        /** When set, used instead of the default "Waiting for N player(s) to join..." (e.g. "Waiting for the other player to join..." for 2-player games) */
        waitingText?: string;
    }

    let { openSlotsCount, gameId, waitingText }: Props = $props();
</script>

<div class="status-section">
    {#if openSlotsCount > 0}
        <p class="waiting-text">
            ⏳ {waitingText ?? `Waiting for ${openSlotsCount} player${openSlotsCount !== 1 ? 's' : ''} to join...`}
        </p>
        <p class="help-text">
            Invite friends with this link (game <strong>{gameId}</strong>):
        </p>
        <div class="invite-row">
            <InviteLinkButton {gameId} />
        </div>
    {:else}
        <p class="waiting-text ready">🚀 All players ready!</p>
    {/if}
</div>

<style>
    .status-section {
        text-align: center;
    }

    .waiting-text {
        font-size: 1.1rem;
        margin-bottom: 0.5rem;
        color: var(--text-primary, #f1f5f9);
    }

    .waiting-text.ready {
        color: #10b981;
        font-weight: 600;
    }

    .help-text {
        font-size: 0.9rem;
        color: var(--text-tertiary, #94a3b8);
        margin-bottom: 1rem;
    }

    .help-text strong {
        color: var(--color-primary-400, #60a5fa);
        font-family: monospace;
        background: rgba(96, 165, 250, 0.1);
        padding: 0.2rem 0.4rem;
        border-radius: 4px;
    }

    .invite-row {
        display: flex;
        justify-content: center;
        margin-bottom: 1rem;
    }
</style>
