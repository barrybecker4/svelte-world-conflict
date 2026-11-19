<script lang="ts">
    import { Button } from 'shared-ui';
    import type { PlayerSlot } from '#lib/game/entities/gameTypes.js';
    import { GALACTOPOLY_CONSTANTS } from '#lib/game/constants/gameConstants.js';

    interface Props {
        playerSlots: PlayerSlot[];
        activePlayerCount: number;
        onAddAI: () => void;
        onAddOpenSlot: () => void;
        onRemoveSlot: (slotIndex: number) => void;
        onUpdateDifficulty?: (slotIndex: number, difficulty: 'easy' | 'medium' | 'hard') => void;
    }

    let { playerSlots, activePlayerCount, onAddAI, onAddOpenSlot, onRemoveSlot, onUpdateDifficulty }: Props = $props();
</script>

<div class="settings-section">
    <h3>Players ({activePlayerCount}/{GALACTOPOLY_CONSTANTS.MAX_PLAYERS})</h3>
    <div class="player-slots">
        {#each playerSlots as slot, index (index)}
            <div class="player-card" class:current={slot.slotIndex === 0}>
                <div class="slot-info">
                    <span class="slot-name">
                        <span class="slot-icon">
                            {#if slot.type === 'Set'}
                                👤
                            {:else if slot.type === 'AI'}
                                🤖
                            {:else}
                                🔓
                            {/if}
                        </span>
                        {#if slot.type === 'Set'}
                            {slot.name || slot.defaultName || 'Player'}
                        {:else if slot.type === 'AI'}
                            {slot.name || slot.defaultName || 'AI Player'}
                        {:else if slot.type === 'Open'}
                            <span class="open-text">Open</span>
                        {/if}
                    </span>
                    {#if slot.type === 'AI' && onUpdateDifficulty}
                        <select
                            class="difficulty-select"
                            value={slot.difficulty || 'easy'}
                            onchange={e =>
                                onUpdateDifficulty(slot.slotIndex, e.currentTarget.value as 'easy' | 'medium' | 'hard')}
                            onclick={e => e.stopPropagation()}
                        >
                            <option value="easy">Easy</option>
                            <option value="medium">Medium</option>
                            <option value="hard">Hard</option>
                        </select>
                    {/if}
                </div>
                {#if slot.slotIndex !== 0}
                    <button class="remove-btn" onclick={() => onRemoveSlot(slot.slotIndex)} title="Remove player">
                        ×
                    </button>
                {/if}
            </div>
        {/each}
    </div>
    <div class="slot-actions">
        {#if activePlayerCount < GALACTOPOLY_CONSTANTS.MAX_PLAYERS}
            <Button variant="secondary" size="sm" onclick={onAddAI} title="Add a computer-controlled player"
                >Add AI</Button
            >
            <Button
                variant="secondary"
                size="sm"
                onclick={onAddOpenSlot}
                title="Add an open slot that other human players can join">Add Open Slot</Button
            >
        {/if}
    </div>
</div>

<style>
    .settings-section {
        margin-bottom: 2rem;
    }

    .player-slots {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        margin: 1rem 0;
    }

    .player-card {
        position: relative;
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 0.75rem;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid #374151;
        border-radius: 8px;
        transition: all 0.2s;
        min-width: 120px;
    }

    .player-card.current {
        border-color: #a855f7;
        background: rgba(168, 85, 247, 0.1);
    }

    .slot-info {
        flex: 1;
        min-width: 0;
    }

    .slot-name {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        font-size: 0.9rem;
    }

    .slot-icon {
        font-size: 1rem;
        flex-shrink: 0;
    }

    .open-text {
        color: #9ca3af;
    }

    .remove-btn {
        position: absolute;
        top: -6px;
        right: -6px;
        width: 20px;
        height: 20px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #374151;
        border: 1px solid #4b5563;
        border-radius: 50%;
        color: #9ca3af;
        font-size: 1rem;
        line-height: 1;
        cursor: pointer;
        transition: all 0.2s;
        opacity: 0;
        padding: 0;
    }

    .player-card:hover .remove-btn {
        opacity: 1;
    }

    .remove-btn:hover {
        background: #ef4444;
        border-color: #ef4444;
        color: white;
    }

    .slot-actions {
        display: flex;
        gap: 0.5rem;
    }

    .difficulty-select {
        margin-top: 0.5rem;
        padding: 0.25rem 0.5rem;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid #4b5563;
        border-radius: 4px;
        color: #e5e7eb;
        font-size: 0.75rem;
        cursor: pointer;
        width: 100%;
    }

    .difficulty-select:hover {
        border-color: #6b7280;
    }

    .difficulty-select:focus {
        outline: none;
        border-color: #a855f7;
    }
</style>
