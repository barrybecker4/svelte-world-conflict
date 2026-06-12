<script lang="ts">
    import type { Player, TankState } from '$lib/game/entities/gameTypes';
    import { healthBarColor } from '$lib/game/rendering/healthBarColor';

    interface LeaderboardPlayer extends Player {
        tank: TankState;
    }

    interface Props {
        sortedPlayers: LeaderboardPlayer[];
        localSlotIndex: number | null;
    }

    let { sortedPlayers, localSlotIndex }: Props = $props();
</script>

<div class="leaderboard">
    <h3>Leaderboard</h3>
    <div class="player-list">
        {#each sortedPlayers as player, index}
            <div
                class="player-row"
                class:current={player.slotIndex === localSlotIndex}
                class:eliminated={!player.tank.alive}
            >
                <span class="rank">#{index + 1}</span>
                <span class="player-color" style="background-color: {player.color}"></span>
                <div class="player-info">
                    <span class="player-name">
                        {player.name}
                        {#if player.isAI && player.difficulty}
                            <span class="ai-difficulty">({player.difficulty})</span>
                        {/if}
                    </span>
                    <div class="hp-row">
                        <div class="hp-bar">
                            <div
                                class="hp-fill"
                                style="width: {player.tank.alive ? (player.tank.health / player.tank.maxHealth) * 100 : 0}%; background: {healthBarColor(player.tank.health / player.tank.maxHealth)}"
                            ></div>
                        </div>
                        <span class="hp-text">
                            {player.tank.alive ? player.tank.health : 0}/{player.tank.maxHealth}
                        </span>
                    </div>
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

    .player-row.eliminated {
        opacity: 0.5;
    }

    .player-row.eliminated .player-name {
        text-decoration: line-through;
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

    .hp-row {
        display: flex;
        align-items: center;
        gap: 0.4rem;
    }

    .hp-bar {
        flex: 1;
        height: 4px;
        background: rgba(0, 0, 0, 0.35);
        border-radius: 2px;
        overflow: hidden;
    }

    .hp-fill {
        height: 100%;
        transition: width 0.15s;
    }

    .hp-text {
        color: #9ca3af;
        font-size: 0.75rem;
        font-family: monospace;
        flex-shrink: 0;
    }
</style>
