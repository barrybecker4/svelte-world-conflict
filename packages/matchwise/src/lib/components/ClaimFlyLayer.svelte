<script lang="ts">
    import type { MatchwiseCard as CardType } from '#lib/game/types.js';
    import MatchwiseCard from './MatchwiseCard.svelte';

    interface FlyCard {
        card: CardType;
        from: DOMRect;
    }

    interface Props {
        cards: FlyCard[];
        targetRect: DOMRect | null;
        active: boolean;
    }

    let { cards, targetRect, active }: Props = $props();

    const target = $derived(
        targetRect ?? { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) }
    );
</script>

{#if active && cards.length > 0}
    <div class="fly-layer" aria-hidden="true" data-testid="claim-fly-layer">
        {#each cards as { card, from }, i (card.id)}
            <div
                class="fly-card"
                style="
                    --from-w: {from.width}px;
                    --from-x: {from.left + from.width / 2}px;
                    --from-y: {from.top + from.height / 2}px;
                    --to-x: {target.left + target.width / 2}px;
                    --to-y: {target.top + target.height / 2}px;
                    --delay: {i * 0.03}s;
                "
            >
                <MatchwiseCard {card} readonly />
            </div>
        {/each}
    </div>
{/if}

<style>
    .fly-layer {
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 900;
    }

    .fly-card {
        position: fixed;
        width: var(--from-w, 4.5rem);
        left: 0;
        top: 0;
        transform: translate(calc(var(--from-x) - 50%), calc(var(--from-y) - 50%)) scale(1);
        animation: fly-to-scorer 0.4s ease-in forwards;
        animation-delay: var(--delay);
    }

    @keyframes fly-to-scorer {
        0% {
            transform: translate(calc(var(--from-x) - 50%), calc(var(--from-y) - 50%)) scale(1);
            opacity: 1;
        }
        100% {
            transform: translate(calc(var(--to-x) - 50%), calc(var(--to-y) - 50%)) scale(0.35);
            opacity: 0.2;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .fly-card {
            animation: none;
            opacity: 0;
        }
    }
</style>
