<script lang="ts">
    import type { LeaderboardPlayer } from '#lib/game/ui/leaderboard.js';

    interface Props {
        sortedPlayers: LeaderboardPlayer[];
        currentPlayer: number | null;
    }

    let { sortedPlayers, currentPlayer }: Props = $props();
</script>

<div class="leaderboard">
    <h3>Players</h3>
    <div class="player-list">
        {#each sortedPlayers as player, index}
            <div class="player-row" class:current={player.slotIndex === currentPlayer}>
                <span class="rank">#{index + 1}</span>
                <span class="player-color" style="background-color: {player.color}"></span>
                <div class="player-info">
                    <span class="player-name" title={player.name}>
                        {player.name}
                        {#if player.isAI && player.aiDifficulty}
                            <span class="ai-difficulty">({player.aiDifficulty})</span>
                        {/if}
                    </span>
                    <span class="material-text">captured: {player.captured}</span>
                </div>
            </div>
        {/each}
    </div>
</div>

<style>
    .leaderboard {
        margin-bottom: 1rem;
    }

    h3 {
        font-size: 0.9rem;
        color: #9ca3af;
        margin: 0 0 0.5rem 0;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .player-list {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .player-row {
        display: flex;
        align-items: flex-start;
        gap: 0.5rem;
        padding: 0.5rem;
        background: rgba(255, 255, 255, 0.05);
        border-radius: 4px;
        font-size: 0.85rem;
        border: 1px solid transparent;
    }

    .player-row.current {
        background: rgba(34, 211, 238, 0.15);
        border-color: rgba(34, 211, 238, 0.4);
    }

    .rank {
        color: #9ca3af;
        width: 24px;
        flex-shrink: 0;
        padding-top: 0.1rem;
    }

    .player-color {
        width: 12px;
        height: 12px;
        border-radius: 50%;
        flex-shrink: 0;
        margin-top: 0.15rem;
        border: 1px solid rgba(255, 255, 255, 0.3);
    }

    .player-info {
        flex: 1;
        min-width: 0;
    }

    .player-name {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        margin-bottom: 0.25rem;
    }

    .ai-difficulty {
        color: #9ca3af;
        font-size: 0.8rem;
    }

    .material-text {
        color: #9ca3af;
        font-size: 0.75rem;
        font-family: monospace;
    }
</style>
