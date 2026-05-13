<script lang="ts">
    import ConnectionStatus from '../ui/ConnectionStatus.svelte';

    interface Props {
        gameId: string;
        playerCount: number;
        maxPlayers: number;
        isConnected?: boolean;
        showConnectionStatus?: boolean;
        /** Shown next to the icon; default "Waiting Room" for lobbies. */
        headline?: string;
    }

    let {
        gameId,
        playerCount,
        maxPlayers,
        isConnected = false,
        showConnectionStatus = true,
        headline = 'Waiting Room'
    }: Props = $props();
</script>

<div class="header">
    <h1>
        🎮 {headline}
        {#if showConnectionStatus}
            <ConnectionStatus {isConnected} />
        {/if}
    </h1>
    <div class="game-info">
        <span class="game-id">Game: {gameId}</span>
        <span class="separator">•</span>
        <span class="player-status">
            {playerCount}/{maxPlayers} players
        </span>
    </div>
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

    .game-info {
        color: var(--text-tertiary, #94a3b8);
        font-size: 0.9rem;
    }

    .separator {
        margin: 0 0.5rem;
        opacity: 0.5;
    }
</style>
