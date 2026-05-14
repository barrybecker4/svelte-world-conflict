<script lang="ts">
    import type { Snippet } from 'svelte';
    import ConnectionStatus from '../ui/ConnectionStatus.svelte';

    interface Props {
        gameId: string;
        playerCount: number;
        maxPlayers: number;
        isConnected?: boolean;
        showConnectionStatus?: boolean;
        /** Shown next to the icon; default "Waiting Room" for lobbies. */
        headline?: string;
        /** When set, replaces the default "Game: … • n/m players" row. */
        subtitle?: Snippet;
    }

    let {
        gameId,
        playerCount,
        maxPlayers,
        isConnected = false,
        showConnectionStatus = true,
        headline = 'Waiting Room',
        subtitle
    }: Props = $props();
</script>

<div class="header">
    <h1>
        🎮 {headline}
        {#if showConnectionStatus}
            <ConnectionStatus {isConnected} />
        {/if}
    </h1>
    {#if subtitle}
        <div class="subtitle-wrap">
            {@render subtitle()}
        </div>
    {:else}
        <div class="game-info">
            <span class="game-id">Game: {gameId}</span>
            <span class="separator">•</span>
            <span class="player-status">
                {playerCount}/{maxPlayers} players
            </span>
        </div>
    {/if}
</div>

<style>
    .header {
        text-align: center;
        margin-bottom: 2rem;
        padding-bottom: 1rem;
        border-bottom: 1px solid var(--border-light, #475569);
    }

    .header h1 {
        margin: 0 0 0.5rem 0;
        font-size: 1.8rem;
        font-weight: 700;
        background: linear-gradient(135deg, #60a5fa, #a855f7);
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        position: relative;
    }

    .subtitle-wrap {
        margin: 0 auto;
        max-width: 36rem;
    }

    .game-info {
        color: var(--text-tertiary, #94a3b8);
        font-size: 0.9rem;
    }

    .separator {
        margin: 0 0.5rem;
        opacity: 0.5;
    }
</style>
