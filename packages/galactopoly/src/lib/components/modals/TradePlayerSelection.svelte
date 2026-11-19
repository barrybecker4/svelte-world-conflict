<script lang="ts">
    import type { Player } from '#lib/game/entities/gameTypes.js';
    import TokenIcon from '../board/TokenIcon.svelte';

    interface Props {
        availablePlayers: Player[];
        onPlayerSelect: (playerSlotIndex: number) => void;
    }

    let { availablePlayers, onPlayerSelect }: Props = $props();
</script>

<div class="player-selection">
    <p class="instruction">Select a player to trade with:</p>
    <div class="players-grid">
        {#each availablePlayers as player}
            <button
                class="player-select-button"
                onclick={e => {
                    e.stopPropagation();
                    onPlayerSelect(player.slotIndex);
                }}
                type="button"
            >
                <TokenIcon token={player.token} slotIndex={player.slotIndex} size="2rem" />
                <span>{player.name}</span>
            </button>
        {/each}
    </div>
</div>

<style>
    .player-selection {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1.5rem;
    }

    .instruction {
        font-size: 1.1rem;
        color: #e2e8f0;
        margin: 0;
    }

    .players-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 1rem;
        width: 100%;
        max-width: 600px;
    }

    .player-select-button {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
        padding: 1rem;
        background: rgba(55, 65, 81, 0.5);
        border: 2px solid rgba(148, 163, 184, 0.3);
        border-radius: 0.5rem;
        color: #e2e8f0;
        cursor: pointer;
        transition: all 0.2s;
    }

    .player-select-button:hover {
        background: rgba(55, 65, 81, 0.7);
        border-color: rgba(148, 163, 184, 0.5);
        transform: translateY(-2px);
    }
</style>
