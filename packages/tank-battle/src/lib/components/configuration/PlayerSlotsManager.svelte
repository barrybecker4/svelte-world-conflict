<script lang="ts">
    import type { PlayerSlot as PlayerSlotType, AiDifficulty } from '$lib/game/entities/gameTypes';
    import PlayerSlotCard from '$lib/components/common/PlayerSlot.svelte';

    interface Props {
        playerSlots: PlayerSlotType[];
        onRemove: (index: number) => void;
        onDifficultyChange: (index: number, difficulty: AiDifficulty) => void;
    }

    let { playerSlots, onRemove, onDifficultyChange }: Props = $props();
</script>

<div class="slots-grid">
    {#each playerSlots as slot (slot.slotIndex)}
        <PlayerSlotCard
            {slot}
            isCurrent={slot.slotIndex === 0}
            showRemoveButton={playerSlots.length > 2}
            onRemove={() => onRemove(slot.slotIndex)}
            onDifficultyChange={d => onDifficultyChange(slot.slotIndex, d)}
        />
    {/each}
</div>

<style>
    .slots-grid {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
</style>
