<script lang="ts">
    import type { PlayerSlot as PlayerSlotType, AiDifficulty, MatchMode } from '#lib/game/entities/gameTypes.js';
    import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import PlayerSlot from '#lib/components/common/PlayerSlot.svelte';

    interface Props {
        playerSlots: PlayerSlotType[];
        matchMode?: MatchMode;
        teamCount?: number;
        onRemove: (index: number) => void;
        onDifficultyChange: (index: number, difficulty: AiDifficulty) => void;
        onTeamChange?: (index: number, teamId: number) => void;
    }

    let {
        playerSlots,
        matchMode = 'ffa',
        teamCount = 2,
        onRemove,
        onDifficultyChange,
        onTeamChange
    }: Props = $props();
</script>

<div class="slots-grid">
    {#each playerSlots as slot (slot.slotIndex)}
        <PlayerSlot
            {slot}
            {matchMode}
            {teamCount}
            isCurrent={slot.slotIndex === 0}
            showRemoveButton={playerSlots.length > WARFRONT_CONSTANTS.MIN_PLAYERS}
            onRemove={() => onRemove(slot.slotIndex)}
            onDifficultyChange={d => onDifficultyChange(slot.slotIndex, d)}
            onTeamChange={teamId => onTeamChange?.(slot.slotIndex, teamId)}
        />
    {/each}
</div>

<style>
    .slots-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
        gap: 0.5rem;
    }
</style>
