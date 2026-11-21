<script lang="ts">
    import type { Player, WarfrontState } from '#lib/game/entities/gameTypes.js';
    import { armySizeBySlot, sortedLeaderboardPlayers } from '#lib/game/ui/leaderboardStats.js';
    import { teamLabel } from '#lib/game/teams/teams.js';

    interface Props {
        gameState: WarfrontState;
        localSlotIndex: number | null;
        /** Spectator mode: clicking a surviving commander moves the camera to their base. */
        onWatchPlayer?: (slotIndex: number) => void;
    }

    let { gameState, localSlotIndex, onWatchPlayer }: Props = $props();

    const armySizes = $derived(armySizeBySlot(gameState));
    const sorted = $derived(sortedLeaderboardPlayers(gameState));
</script>

{#snippet row(player: Player)}
    <span class="player-color" style="background-color: {player.color}"></span>
    <div class="player-info">
        <span class="player-name" title={player.name}>
            {player.name}
            {#if gameState.gameplaySettings.matchMode === 'teams'}
                <span class="team-badge">{teamLabel(player.teamId)}</span>
            {/if}
            {#if player.isAI && player.difficulty}
                <span class="ai-difficulty">({player.difficulty})</span>
            {/if}
        </span>
        <span
            class="score"
            data-testid="player-army"
            title={player.eliminated
                ? `Eliminated · Units killed: ${player.unitsKilled}`
                : `Army size: ${armySizes.get(player.slotIndex) ?? 0} · Units killed: ${player.unitsKilled}`}
        >
            {#if player.eliminated}
                OUT {player.unitsKilled}K
            {:else}
                {armySizes.get(player.slotIndex) ?? 0}⚔ {player.unitsKilled}K
            {/if}
        </span>
    </div>
{/snippet}

<div class="leaderboard">
    <h3>Commanders</h3>
    <div class="player-list">
        {#each sorted as player (player.slotIndex)}
            {#if onWatchPlayer && !player.eliminated}
                <button
                    type="button"
                    class="player-row watchable"
                    class:current={player.slotIndex === localSlotIndex}
                    title={`View ${player.name}'s base`}
                    data-testid="watch-player"
                    onclick={() => onWatchPlayer?.(player.slotIndex)}
                >
                    {@render row(player)}
                </button>
            {:else}
                <div
                    class="player-row"
                    class:current={player.slotIndex === localSlotIndex}
                    class:eliminated={player.eliminated}
                >
                    {@render row(player)}
                </div>
            {/if}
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
    button.player-row {
        width: 100%;
        border: none;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
        touch-action: manipulation;
    }
    button.player-row:hover {
        background: rgba(255, 255, 255, 0.1);
    }
    button.player-row:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 2px;
    }
    .player-row.current {
        background: rgba(34, 211, 238, 0.15);
        border: 1px solid rgba(34, 211, 238, 0.4);
    }
    .player-row.eliminated {
        opacity: 0.45;
    }
    .player-color {
        width: 12px;
        height: 12px;
        border-radius: 50%;
        flex-shrink: 0;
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
    .team-badge {
        color: #94a3b8;
        font-size: 0.7rem;
        margin-left: 0.25rem;
    }
    .score {
        color: #9ca3af;
        font-size: 0.75rem;
        font-family: monospace;
        flex-shrink: 0;
    }
</style>
