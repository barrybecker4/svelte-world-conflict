<script lang="ts">
    import type { Player } from '#lib/game/entities/gameTypes.js';

    interface Props {
        players: Player[];
        localSlotIndex: number | null;
    }

    let { players, localSlotIndex }: Props = $props();
</script>

<div class="leaderboard">
    <h3>Steal Leaderboard</h3>
    <div class="player-list">
        {#each players as player, index}
            <div class="player-row" class:current={player.slotIndex === localSlotIndex}>
                <span class="rank">#{index + 1}</span>
                <span class="player-color" style="background-color: {player.color}"></span>
                <div class="player-info">
                    <span class="player-name" title={player.name}>
                        {player.name}
                        {#if player.isAI && player.difficulty}
                            <span class="ai-difficulty">({player.difficulty})</span>
                        {/if}
                    </span>
                    <span class="score" data-testid="player-steal">
                        {Math.floor(player.stealVolume)} steal
                        <span class="own">/ {Math.floor(player.ownDrained)} own</span>
                    </span>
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
        margin: 0 0 0.5rem;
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
        align-items: center;
        gap: 0.5rem;
        padding: 0.5rem;
        background: rgba(255, 255, 255, 0.05);
        border-radius: 4px;
        font-size: 0.85rem;
    }
    .player-row.current {
        background: rgba(34, 211, 238, 0.15);
        border: 1px solid rgba(34, 211, 238, 0.4);
    }
    .rank {
        color: #9ca3af;
        width: 24px;
    }
    .player-color {
        width: 12px;
        height: 12px;
        border-radius: 50%;
    }
    .player-info {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
    }
    .player-name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        min-width: 0;
    }
    .ai-difficulty {
        color: #9ca3af;
        font-size: 0.8rem;
    }
    .score {
        color: #9ca3af;
        font-size: 0.75rem;
        font-family: monospace;
        flex-shrink: 0;
        text-align: right;
    }
    .own {
        color: #64748b;
    }
</style>
