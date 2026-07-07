<script lang="ts">
    import type { MatchwiseCard as CardType } from '$lib/game/types';
    import { HUE_COLORS } from '$lib/game/constants';

    interface Props {
        card: CardType;
        selected?: boolean;
        disabled?: boolean;
        onclick?: () => void;
    }

    let { card, selected = false, disabled = false, onclick }: Props = $props();

    const hue = $derived(HUE_COLORS[card.hue] ?? HUE_COLORS[0]);
    const patternId = $derived(`dots-${card.id}`);
</script>

<button
    type="button"
    class="card-tile"
    class:selected
    class:disabled
    data-testid="matchwise-card-{card.id}"
    {disabled}
    onclick={onclick}
    aria-pressed={selected}
>
    <svg viewBox="0 0 80 100" class="card-svg" aria-hidden="true">
        {#if card.fill === 1}
            <defs>
                <pattern id={patternId} width="6" height="6" patternUnits="userSpaceOnUse">
                    <circle cx="2" cy="2" r="1.5" fill={hue} />
                </pattern>
            </defs>
        {/if}
        {#each Array(card.count + 1) as _, i (i)}
            {@const y = 18 + i * 26}
            <g transform="translate(40, {y})">
                {#if card.glyph === 0}
                    <polygon
                        points="0,-14 12,10 -12,10"
                        fill={card.fill === 2 ? 'none' : card.fill === 1 ? `url(#${patternId})` : hue}
                        stroke={hue}
                        stroke-width={card.fill === 2 ? 3 : 0}
                    />
                {:else if card.glyph === 1}
                    <rect
                        x="-12"
                        y="-12"
                        width="24"
                        height="24"
                        fill={card.fill === 2 ? 'none' : card.fill === 1 ? `url(#${patternId})` : hue}
                        stroke={hue}
                        stroke-width={card.fill === 2 ? 3 : 0}
                    />
                {:else}
                    <circle
                        cx="0"
                        cy="0"
                        r="12"
                        fill={card.fill === 2 ? 'none' : card.fill === 1 ? `url(#${patternId})` : hue}
                        stroke={hue}
                        stroke-width={card.fill === 2 ? 3 : 0}
                    />
                {/if}
            </g>
        {/each}
    </svg>
</button>

<style>
    .card-tile {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        aspect-ratio: 4 / 5;
        padding: 0.35rem;
        border-radius: 0.75rem;
        border: 2px solid var(--color-border, #3f3f46);
        background: var(--color-surface-raised, #18181b);
        cursor: pointer;
        transition:
            border-color 0.15s,
            box-shadow 0.15s,
            transform 0.1s;
    }

    .card-tile:hover:not(.disabled) {
        border-color: var(--game-accent-primary, #a78bfa);
    }

    .card-tile.selected {
        border-color: var(--game-accent-primary, #fbbf24);
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--game-accent-primary, #fbbf24) 40%, transparent);
        transform: scale(1.02);
    }

    .card-tile.disabled {
        opacity: 0.55;
        cursor: not-allowed;
    }

    .card-svg {
        width: 100%;
        height: 100%;
    }
</style>
