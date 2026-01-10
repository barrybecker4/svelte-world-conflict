<script lang="ts">
    import GameCard from './GameCard.svelte';

    interface Props {
        games: any[];
        loading: boolean;
        error: string | null;
        onJoinGame: (gameId: string, slotIndex: number) => void;
    }

    let { games, loading, error, onJoinGame }: Props = $props();
</script>

{#if error}
    <div class="error">{error}</div>
{/if}

{#if loading}
    <div class="loading">Loading games...</div>
{:else if games.length > 0}
    <div class="games-list">
        <h3>Open Games ({games.length})</h3>
        {#each games as game}
            <GameCard
                {game}
                onjoin={(e) => onJoinGame(e.gameId, e.slotIndex)}
            />
        {/each}
    </div>
{:else}
    <div class="no-games">
        <p class="no-games-title">No games available</p>
        <p class="no-games-subtitle">Waiting for open games... Create one to get started!</p>
    </div>
{/if}

<style>
    .error {
        background: rgba(239, 68, 68, 0.1);
        border: 1px solid #ef4444;
        padding: 0.75rem;
        border-radius: 8px;
        color: #fca5a5;
        margin-bottom: 1rem;
    }

    .loading {
        text-align: center;
        color: #9ca3af;
        padding: 2rem;
    }

    .no-games {
        text-align: center;
        padding: 2rem;
    }

    .no-games-title {
        font-size: 1.25rem;
        font-weight: 600;
        color: #e5e7eb;
        margin: 0 0 0.5rem;
    }

    .no-games-subtitle {
        color: #9ca3af;
        margin: 0;
    }

    .games-list {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    h3 {
        margin: 0 0 1rem;
        color: #e5e7eb;
    }
</style>
