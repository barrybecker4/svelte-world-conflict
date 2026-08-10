<script lang="ts">
    import type { PlayerSlot as PlayerSlotType, AiDifficulty } from '$lib/game/entities/gameTypes';
    import { getPlayerColor, getPlayerDefaultName } from '$lib/game/constants/playerConfigs';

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
            <div class="slot-title">
                Seat {slot.slotIndex + 1}
                {#if slot.slotIndex === 0}
                    <span class="you">You</span>
                {/if}
            </div>
            <div class="slot-name">
                {slot.type === 'Set'
                    ? slot.name || getPlayerDefaultName(slot.slotIndex)
                    : slot.type === 'AI'
                      ? slot.name || 'AI'
                      : 'Open'}
            </div>
            <div class="slot-type">{slot.type}</div>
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
                    value={slot.difficulty ?? 'easy'}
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
    .slot-title {
        font-size: 0.75rem;
        color: #94a3b8;
        display: flex;
        justify-content: space-between;
    }
    .you {
        color: #2dd4bf;
    }
    .slot-name {
        font-weight: 600;
        color: var(--slot-color);
    }
    .slot-type {
        font-size: 0.7rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #64748b;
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
