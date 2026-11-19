<script lang="ts">
    import type { PlayerSlot, AiDifficulty } from '#lib/game/entities/gameTypes.js';
    import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import PlayerSlotComponent from '../common/PlayerSlot.svelte';

    export let playerSlots: PlayerSlot[];
    export let canAddMorePlayers: boolean;
    export let onAddOpenSlot: () => void;
    export let onAddAIPlayer: () => void;
    export let onRemoveSlot: (slotIndex: number) => void;
    export let onUpdateDifficulty: (slotIndex: number, difficulty: AiDifficulty) => void;
    export let allowExpertDifficulty: boolean = false;
</script>

<section class="players-section">
    <h2>Players ({playerSlots.length})</h2>

    <div class="add-player-buttons">
        <button
            type="button"
            class="add-btn add-open"
            on:click={onAddOpenSlot}
            disabled={!canAddMorePlayers}
            title="Add an open slot that other human players can join"
        >
            <span class="add-icon">+</span>
            Add Open Slot
        </button>
        <button
            type="button"
            class="add-btn add-ai"
            on:click={onAddAIPlayer}
            disabled={!canAddMorePlayers}
            title="Add a computer-controlled player"
        >
            <span class="add-icon">+</span>
            Add AI Player
        </button>
    </div>

    <div class="player-grid">
        {#each playerSlots as slot (slot.slotIndex)}
            <PlayerSlotComponent
                {slot}
                isCurrent={slot.slotIndex === 0}
                showRemoveButton={true}
                onRemove={() => onRemoveSlot(slot.slotIndex)}
                onDifficultyChange={difficulty => onUpdateDifficulty(slot.slotIndex, difficulty)}
                {allowExpertDifficulty}
            />
        {/each}
    </div>

    {#if !canAddMorePlayers}
        <p class="hint">Maximum {GALACTIC_CONSTANTS.MAX_PLAYERS} players reached</p>
    {/if}
</section>

<style>
    .players-section {
        margin-bottom: 0.75em;
    }

    h2 {
        margin: 0 0 0.5em;
        font-size: 0.9em;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .add-player-buttons {
        display: flex;
        gap: 0.6em;
        margin-bottom: 0.6em;
    }

    .add-btn {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.4em;
        padding: 0.5em 0.75em;
        min-height: 2.75em;
        background: rgba(255, 255, 255, 0.03);
        border: 2px dashed #4b5563;
        border-radius: 0.5em;
        color: #9ca3af;
        font-size: 0.85em;
        cursor: pointer;
        transition: all 0.2s;
        touch-action: manipulation;
    }

    .add-btn:hover:not(:disabled) {
        background: rgba(255, 255, 255, 0.08);
        color: #e5e7eb;
    }

    .add-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
    }

    .add-btn.add-open:hover:not(:disabled) {
        border-color: #3b82f6;
        color: #60a5fa;
    }

    .add-btn.add-ai:hover:not(:disabled) {
        border-color: #a855f7;
        color: #c084fc;
    }

    .add-icon {
        font-size: 1.25em;
        font-weight: bold;
        line-height: 1;
    }

    .player-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(8.75em, 1fr));
        gap: 0.5em;
        margin-bottom: 0.5em;
    }

    .hint {
        font-size: 0.8em;
        color: #9ca3af;
        text-align: center;
        margin: 0;
    }

    @media (max-width: 640px) {
        .player-grid {
            grid-template-columns: repeat(2, 1fr);
        }
    }
</style>
