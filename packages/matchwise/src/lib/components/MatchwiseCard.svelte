<script lang="ts">
    import type { MatchwiseCard as CardType } from '#lib/game/types.js';
    import { GLASS_FILL_OPACITY, HUE_COLORS } from '#lib/game/constants.js';

    interface Props {
        card: CardType;
        selected?: boolean;
        claimHighlight?: boolean;
        claimGlow?: boolean;
        hintHighlight?: boolean;
        disabled?: boolean;
        readonly?: boolean;
        size?: 'normal' | 'mini';
        onclick?: () => void;
    }

    let {
        card,
        selected = false,
        claimHighlight = false,
        claimGlow = false,
        hintHighlight = false,
        disabled = false,
        readonly = false,
        size = 'normal',
        onclick
    }: Props = $props();

    const hue = $derived(HUE_COLORS[card.hue] ?? HUE_COLORS[0]);
    const glowFilterId = $derived(`glass-glow-${card.id}`);
    const isSolid = $derived(card.fill === 0);
    const isGlass = $derived(card.fill === 1);
    const isOutline = $derived(card.fill === 2);
    const shapeFill = $derived(isOutline ? 'none' : hue);
    const shapeFillOpacity = $derived(isGlass ? GLASS_FILL_OPACITY : 1);
    const shapeStroke = $derived(isSolid ? 'none' : hue);
    const shapeStrokeWidth = $derived(isSolid ? 0 : isGlass ? 0.5 : 3);
    const shapeFilter = $derived(isGlass ? `url(#${glowFilterId})` : undefined);
    // Outline stroke is centered on the path and visually enlarges glyphs; shrink the path
    // so thick borders leave a clear gap, especially on 3-symbol cards.
    const s = $derived(isOutline ? 0.92 : 1);
    const shapeStep = $derived(card.count === 2 ? 29 : 27);
    // Crop empty SVG margins on mini tiles so glyphs read larger in match history.
    const viewBox = $derived(size === 'mini' ? '14 6 52 88' : '0 0 80 100');
</script>

<button
    type="button"
    class="card-tile"
    class:selected
    class:claim-highlight={claimHighlight}
    class:claim-glow={claimGlow}
    class:hint-highlight={hintHighlight}
    class:disabled
    class:readonly
    class:mini={size === 'mini'}
    data-testid="matchwise-card-{card.id}"
    data-hint-highlight={hintHighlight ? 'true' : undefined}
    disabled={disabled && !readonly}
    onclick={readonly ? undefined : onclick}
    aria-pressed={selected}
    tabindex={readonly ? -1 : undefined}
>
    <svg viewBox={viewBox} class="card-svg" aria-hidden="true">
        {#if isGlass}
            <defs>
                <filter id={glowFilterId} x="-50%" y="-50%" width="200%" height="200%">
                    <feDropShadow dx="0" dy="0" stdDeviation="2.5" flood-color={hue} flood-opacity="0.55" />
                </filter>
            </defs>
        {/if}
        {#each Array(card.count + 1) as _, i (i)}
            {@const shapeCount = card.count + 1}
            {@const y = 50 - ((shapeCount - 1) * shapeStep) / 2 + i * shapeStep}
            <g transform="translate(40, {y})" filter={shapeFilter}>
                {#if card.glyph === 0}
                    <polygon
                        points="0,{-14 * s} {12 * s},{10 * s} {-12 * s},{10 * s}"
                        fill={shapeFill}
                        fill-opacity={shapeFillOpacity}
                        stroke={shapeStroke}
                        stroke-width={shapeStrokeWidth}
                    />
                {:else if card.glyph === 1}
                    <rect
                        x={-12 * s}
                        y={-12 * s}
                        width={24 * s}
                        height={24 * s}
                        rx={3 * s}
                        fill={shapeFill}
                        fill-opacity={shapeFillOpacity}
                        stroke={shapeStroke}
                        stroke-width={shapeStrokeWidth}
                    />
                {:else}
                    <circle
                        cx="0"
                        cy="0"
                        r={12 * s}
                        fill={shapeFill}
                        fill-opacity={shapeFillOpacity}
                        stroke={shapeStroke}
                        stroke-width={shapeStrokeWidth}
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
        border: 1px solid var(--color-border, #3a4556);
        background: var(--color-card-face, #0a0c10);
        cursor: pointer;
        transition:
            border-color 0.15s,
            box-shadow 0.15s,
            transform 0.1s;
    }

    .card-tile:hover:not(.disabled):not(.selected) {
        border-color: var(--card-selection-soft, #fcd34d);
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--card-selection, #fbbf24) 45%, transparent);
    }

    .card-tile.selected {
        border-color: var(--card-selection, #fbbf24);
        box-shadow:
            0 0 0 3px color-mix(in srgb, var(--card-selection, #fbbf24) 60%, transparent),
            0 0 14px color-mix(in srgb, var(--card-selection, #fbbf24) 40%, transparent);
        transform: scale(1.03);
    }

    .card-tile.claim-highlight {
        border-color: var(--card-selection, #fbbf24);
        box-shadow: 0 0 0 3px color-mix(in srgb, var(--card-selection, #fbbf24) 60%, transparent);
        z-index: 1;
    }

    .card-tile.claim-glow {
        border-color: var(--card-selection, #fbbf24);
        box-shadow:
            0 0 0 3px color-mix(in srgb, var(--card-selection, #fbbf24) 60%, transparent),
            0 0 18px color-mix(in srgb, var(--card-selection, #fbbf24) 55%, transparent);
        transform: scale(1.04);
        z-index: 1;
    }

    .card-tile.hint-highlight {
        border-color: var(--game-accent, #34d399);
        box-shadow:
            0 0 0 3px color-mix(in srgb, var(--game-accent, #34d399) 55%, transparent),
            0 0 16px color-mix(in srgb, var(--game-accent, #34d399) 40%, transparent);
        animation: hint-pulse 1.2s ease-in-out 2;
        z-index: 1;
    }

    @keyframes hint-pulse {
        0%,
        100% {
            transform: scale(1);
        }
        50% {
            transform: scale(1.04);
        }
    }

    .card-tile.mini {
        /* Near-zero padding so the SVG (and glyphs) use the full tile. */
        padding: 0.05rem;
        border-radius: 0.35rem;
    }

    .card-tile.disabled {
        opacity: 0.55;
        cursor: not-allowed;
    }

    .card-tile.readonly {
        cursor: default;
        pointer-events: none;
    }

    .card-svg {
        width: 100%;
        height: 100%;
    }
</style>
