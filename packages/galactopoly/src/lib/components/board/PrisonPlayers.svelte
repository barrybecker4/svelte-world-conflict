<script lang="ts">
    import type { Player } from '$lib/game/entities/gameTypes';
    import PlayerTokens from './PlayerTokens.svelte';

    interface Props {
        prisoners: Player[];
        visitors: Player[];
        isAnimating: (slotIndex: number) => boolean;
        isDiagonalAnimation: (slotIndex: number) => boolean;
        isCurrentPlayer: (slotIndex: number) => boolean;
        getPlayerColorBySlot: (slotIndex: number) => string;
    }

    let {
        prisoners,
        visitors,
        isAnimating,
        isDiagonalAnimation,
        isCurrentPlayer,
        getPlayerColorBySlot
    }: Props = $props();
</script>

<!-- Prisoners behind bars -->
{#if prisoners.length > 0}
    <PlayerTokens
        players={prisoners}
        {isAnimating}
        {isDiagonalAnimation}
        {isCurrentPlayer}
        {getPlayerColorBySlot}
        positionMode="prison"
    />
{/if}
<!-- Visitors above bars -->
{#if visitors.length > 0}
    <PlayerTokens
        players={visitors}
        {isAnimating}
        {isDiagonalAnimation}
        {isCurrentPlayer}
        {getPlayerColorBySlot}
        positionMode="visiting"
    />
{/if}
