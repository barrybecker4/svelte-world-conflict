<script lang="ts">
    import type { MatchwiseCard as CardType } from '$lib/game/types';
    import MatchwiseCard from './MatchwiseCard.svelte';

    interface Props {
        cards: CardType[];
        selectedIds: string[];
        disabled?: boolean;
        ontoggle: (cardId: string) => void;
    }

    let { cards, selectedIds, disabled = false, ontoggle }: Props = $props();
</script>

<div class="matchwise-board" data-testid="matchwise-board">
    {#each cards as card (card.id)}
        <MatchwiseCard
            {card}
            selected={selectedIds.includes(card.id)}
            {disabled}
            onclick={() => ontoggle(card.id)}
        />
    {/each}
</div>

<style>
    .matchwise-board {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 0.65rem;
        width: 100%;
        max-width: 42rem;
        margin: 0 auto;
    }

    @media (max-width: 640px) {
        .matchwise-board {
            gap: 0.45rem;
        }
    }
</style>
