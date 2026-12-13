<script lang="ts">
    import { onMount } from 'svelte';
    import InviteLinkButton from './InviteLinkButton.svelte';
    import QrCode from './QrCode.svelte';
    import { buildGameInviteUrl } from '../../utils/inviteLink';

    interface Props {
        gameId: string;
        roomCode: string;
        shareTitle?: string;
    }

    let { gameId, roomCode, shareTitle = 'Join my game' }: Props = $props();

    let inviteUrl = $state('');
    onMount(() => {
        inviteUrl = buildGameInviteUrl(gameId);
    });
</script>

<section class="room-invite" data-testid="room-invite-panel" aria-label="Invite friends">
    <div class="code-block">
        <p class="code-label">Room code</p>
        <p class="room-code" data-testid="room-code">{roomCode}</p>
        <p class="code-hint">Friends type this code on the home screen</p>
    </div>

    <div class="share-block">
        {#if inviteUrl}
            <QrCode value={inviteUrl} size={132} label="Scan to join" />
        {/if}
        <InviteLinkButton {gameId} url={inviteUrl || undefined} {shareTitle} label="Share link" size="sm" />
    </div>
</section>

<style>
    .room-invite {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 1rem;
        align-items: center;
        margin: 0 0 1.25rem;
        padding: 1rem 1.1rem;
        border-radius: 12px;
        border: 1px solid rgba(148, 163, 184, 0.25);
        background: rgba(2, 6, 23, 0.4);
    }

    .code-block {
        min-width: 0;
    }

    .code-label {
        margin: 0 0 0.35rem;
        font-size: 0.75rem;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--text-tertiary);
    }

    .room-code {
        margin: 0;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: clamp(2rem, 6vw, 2.75rem);
        font-weight: 800;
        letter-spacing: 0.28em;
        line-height: 1.1;
        color: var(--text-primary);
    }

    .code-hint {
        margin: 0.45rem 0 0;
        font-size: 0.8rem;
        color: var(--text-secondary);
    }

    .share-block {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.55rem;
    }

    @media (max-width: 560px) {
        .room-invite {
            grid-template-columns: 1fr;
            justify-items: center;
            text-align: center;
        }

        .room-code {
            letter-spacing: 0.2em;
        }
    }
</style>
