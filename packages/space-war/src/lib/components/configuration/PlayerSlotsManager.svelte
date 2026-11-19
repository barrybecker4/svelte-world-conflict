<script lang="ts">
    import type { PlayerSlot as PlayerSlotType, AiDifficulty } from '#lib/game/entities/gameTypes.js';
    import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import PlayerSlot from '#lib/components/common/PlayerSlot.svelte';

    interface Props {
        playerSlots: PlayerSlotType[];
        onRemove: (index: number) => void;
        onDifficultyChange: (index: number, difficulty: AiDifficulty) => void;
    }

    let { playerSlots, onRemove, onDifficultyChange }: Props = $props();
</script>

<div class="slots-grid">
    {#each playerSlots as slot (slot.slotIndex)}
        <PlayerSlot
            {slot}
            isCurrent={slot.slotIndex === 0}
            showRemoveButton={playerSlots.length > SPACE_WAR_CONSTANTS.MIN_PLAYERS}
            onRemove={() => onRemove(slot.slotIndex)}
            onDifficultyChange={d => onDifficultyChange(slot.slotIndex, d)}
        />
    {/each}
</div>

<style>
    .slots-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
        gap: 0.5rem;
    }
</style>
