<script lang="ts">
    import { goto } from '$app/navigation';
    import ReclaimPlayerScreen from '$lib/components/session/ReclaimPlayerScreen.svelte';
    import type { GameRecord } from '@dnd/game-core/types';

    interface Props {
        game: GameRecord;
        gameId: string;
        scenarioTitle: string;
        availableSlots: number[];
        onSelect: (slotIndex: number) => void;
    }

    let { game, gameId, scenarioTitle, availableSlots, onSelect }: Props = $props();
</script>

<ReclaimPlayerScreen
    {game}
    {gameId}
    {scenarioTitle}
    {availableSlots}
    onSelect={onSelect}
    onLeave={() => goto('/')}
/>
