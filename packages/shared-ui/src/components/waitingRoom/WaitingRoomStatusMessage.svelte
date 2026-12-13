<script lang="ts">
    import { onMount } from 'svelte';
    import InviteLinkButton from './InviteLinkButton.svelte';
    import { buildGameInviteUrl } from '../../utils/inviteLink';

    interface Props {
        openSlotsCount: number;
        gameId: string;
        /** When set, used instead of the default waiting message */
        waitingText?: string;
        /** Warns that the match starts on its own once every seat is filled. */
        autoStartHint?: string;
        /** When seats are full and this viewer is not the host. */
        waitingForHostText?: string;
        /** True when this client may press Start. */
        canStart?: boolean;
        /** Hide the classic invite URL row when a RoomInvitePanel already shows share/QR. */
        showInviteLinkRow?: boolean;
    }

    let {
        openSlotsCount,
        gameId,
        waitingText,
        autoStartHint,
        waitingForHostText,
        canStart = false,
        showInviteLinkRow = true
    }: Props = $props();

    // window.origin is client-only; fill after mount so SSR markup stays stable.
    let inviteUrl = $state('');
    onMount(() => {
        inviteUrl = buildGameInviteUrl(gameId);
    });
</script>

{#if openSlotsCount > 0}
    <div class="status-box">
        <div class="status-row">
            <span class="status-text">
                {#if waitingText}
                    {waitingText}
                {:else}
                    Waiting for <strong>{openSlotsCount} more {openSlotsCount === 1 ? 'player' : 'players'}</strong>
                    {#if showInviteLinkRow}
                        — share the link:
                    {/if}
                {/if}
            </span>
            {#if showInviteLinkRow}
                <InviteLinkButton {gameId} label="Copy link" size="sm" variant="secondary" />
            {/if}
        </div>
        {#if showInviteLinkRow && inviteUrl}
            <input
                class="invite-url"
                type="text"
                readonly
                value={inviteUrl}
                aria-label="Game link"
                data-testid="invite-url"
                onfocus={e => e.currentTarget.select()}
            />
        {/if}
        {#if autoStartHint}
            <p class="auto-start-hint" data-testid="auto-start-hint">{autoStartHint}</p>
        {/if}
    </div>
{:else if canStart}
    <p class="status-ready" data-testid="host-ready-to-start">Everyone is here — press Start when ready</p>
{:else}
    <p class="status-ready waiting-host" data-testid="waiting-for-host">
        {waitingForHostText ?? 'Waiting for the host to start'}
    </p>
{/if}

<style>
    .status-box {
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
        background: rgba(30, 41, 59, 0.4);
        border: 1px solid var(--border-medium);
        border-radius: 10px;
        padding: 0.875rem 1.1rem;
    }

    .status-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
    }

    .invite-url {
        width: 100%;
        box-sizing: border-box;
        padding: 0.45rem 0.6rem;
        border: 1px solid var(--border-medium);
        border-radius: 6px;
        background: rgba(15, 23, 42, 0.6);
        color: var(--text-primary);
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.8rem;
    }

    .invite-url:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 1px;
    }

    .auto-start-hint {
        margin: 0;
        font-size: 0.8rem;
        color: var(--color-warning, #fbbf24);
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

    .status-ready.waiting-host {
        color: var(--text-secondary);
        font-weight: 500;
    }
</style>
