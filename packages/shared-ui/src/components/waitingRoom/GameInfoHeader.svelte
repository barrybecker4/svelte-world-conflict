<script lang="ts">
    import type { Snippet } from 'svelte';
    import ConnectionStatus from '../ui/ConnectionStatus.svelte';
    import { pluralize } from '../../utils/pluralize';

    interface Props {
        gameId: string;
        roomCode?: string;
        playerCount: number;
        maxPlayers: number;
        isConnected?: boolean;
        /** First connection attempt still in flight (neutral badge instead of "Offline"). */
        wsConnecting?: boolean;
        showConnectionStatus?: boolean;
        /** Hide the game id chip when a friendlier identifier (room code) is shown elsewhere. */
        showGameId?: boolean;
        /** Shown as the heading; default "Waiting Room". */
        headline?: string;
        /** When set, replaces the default "Game: … • n/m players" row. */
        subtitle?: Snippet;
    }

    let {
        gameId,
        roomCode,
        playerCount,
        maxPlayers,
        isConnected = false,
        wsConnecting = false,
        showConnectionStatus = true,
        showGameId = false,
        headline = 'Waiting Room',
        subtitle
    }: Props = $props();
</script>

<div class="header">
    <div class="header-left">
        <h1>{headline}</h1>
        {#if subtitle}
            <div class="subtitle-wrap">{@render subtitle()}</div>
        {:else}
            <div class="game-info">
                {#if roomCode}
                    <code class="game-id-chip" data-testid="waiting-room-code">{roomCode}</code>
                    <span class="separator">·</span>
                {:else if showGameId}
                    <code class="game-id-chip">{gameId}</code>
                    <span class="separator">·</span>
                {/if}
                <span class="player-status">{playerCount}/{pluralize(maxPlayers, 'player')}</span>
            </div>
        {/if}
    </div>
    {#if showConnectionStatus}
        <ConnectionStatus {isConnected} connecting={wsConnecting} />
    {/if}
</div>

<style>
    .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        margin-bottom: 1.75rem;
        padding-bottom: 1rem;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }

    /* Subtitle content sized in percentages (bars, meters) needs a width that does not depend on the headline text. */
    .header-left {
        display: flex;
        flex: 1;
        min-width: 0;
        flex-direction: column;
        gap: 0.4rem;
    }

    h1 {
        /* Keeps the gradient fitted to the text rather than the whole column. */
        align-self: flex-start;
        margin: 0;
        font-size: 1.8rem;
        font-weight: 700;
        background: linear-gradient(135deg, var(--game-accent-soft), var(--game-accent));
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }

    .subtitle-wrap {
        max-width: 36rem;
    }

    .game-info {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        color: var(--text-tertiary);
        font-size: 0.9rem;
    }

    .game-id-chip {
        font-size: 0.825rem;
        font-weight: 600;
        color: var(--text-primary);
        background: rgba(96, 165, 250, 0.1);
        border: 1px solid rgba(96, 165, 250, 0.2);
        padding: 0.2rem 0.5rem;
        border-radius: 4px;
    }

    .separator {
        opacity: 0.5;
    }
</style>
