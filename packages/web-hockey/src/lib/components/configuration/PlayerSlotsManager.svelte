<script lang="ts">
    import {
        DEFAULT_AI_DIFFICULTY,
        type PlayerSlot as PlayerSlotType,
        type AiDifficulty
    } from '#lib/game/entities/gameTypes.js';
    import { getPlayerColor, getPlayerDefaultName } from '#lib/game/constants/playerConfigs.js';

    interface Props {
        playerSlots: PlayerSlotType[];
        onDifficultyChange: (index: number, difficulty: AiDifficulty) => void;
        onSetAI: (index: number) => void;
        onSetOpen: (index: number) => void;
    }

    let { playerSlots, onDifficultyChange, onSetAI, onSetOpen }: Props = $props();
</script>

<div class="slots-grid">
    {#each playerSlots as slot (slot.slotIndex)}
        <div class="slot" style="--slot-color: {getPlayerColor(slot.slotIndex)}">
            <div class="slot-name">
                {slot.type === 'Set'
                    ? slot.name || getPlayerDefaultName(slot.slotIndex)
                    : slot.type === 'AI'
                      ? slot.name || 'AI'
                      : 'Open'}
                {#if slot.slotIndex === 0}
                    <span class="you">You</span>
                {/if}
            </div>
            {#if slot.slotIndex !== 0}
                <div class="slot-actions">
                    <button type="button" class:active={slot.type === 'AI'} onclick={() => onSetAI(slot.slotIndex)}
                        >AI</button
                    >
                    <button type="button" class:active={slot.type === 'Open'} onclick={() => onSetOpen(slot.slotIndex)}
                        >Open</button
                    >
                </div>
            {/if}
            {#if slot.type === 'AI'}
                <select
                    value={slot.difficulty ?? DEFAULT_AI_DIFFICULTY}
                    onchange={e =>
                        onDifficultyChange(slot.slotIndex, (e.target as HTMLSelectElement).value as AiDifficulty)}
                    aria-label="AI difficulty"
                >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                </select>
            {/if}
        </div>
    {/each}
</div>

<style>
    .slots-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
        gap: 0.5rem;
    }
    .slot {
        border: 1px solid color-mix(in srgb, var(--slot-color) 50%, transparent);
        border-radius: 0.5rem;
        padding: 0.6rem;
        background: rgba(15, 23, 42, 0.55);
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }
    .slot-name {
        font-weight: 600;
        color: var(--slot-color);
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 0.35rem;
    }
    .you {
        font-size: 0.75rem;
        font-weight: 500;
        color: #2dd4bf;
    }
    .slot-actions {
        display: flex;
        gap: 0.25rem;
    }
    .slot-actions button {
        flex: 1;
        font-size: 0.7rem;
        padding: 0.25rem;
        border-radius: 0.25rem;
        border: 1px solid #475569;
        background: transparent;
        color: #cbd5e1;
        cursor: pointer;
    }
    .slot-actions button.active {
        border-color: #2dd4bf;
        color: #2dd4bf;
    }
    select {
        background: #0f172a;
        color: #e2e8f0;
        border: 1px solid #475569;
        border-radius: 0.25rem;
        padding: 0.25rem;
    }
</style>
