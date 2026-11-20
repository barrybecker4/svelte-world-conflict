<script lang="ts">
    import type { MatchwiseCard as CardType } from '#lib/game/types.js';
    import {
        COUNT_VALUE_LABELS,
        FILL_VALUE_LABELS,
        GLYPH_VALUE_LABELS,
        HUE_VALUE_LABELS
    } from '#lib/game/traitLabels.js';
    import { pipSizePx } from '#lib/theme.js';
    import Pip from './Pip.svelte';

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

    const symbolCount = $derived(card.count + 1);
    const sizePx = $derived(pipSizePx(card.count, size));

    const ariaLabel = $derived.by(() => {
        const fill = FILL_VALUE_LABELS[card.fill];
        const color = HUE_VALUE_LABELS[card.hue];
        const shape = GLYPH_VALUE_LABELS[card.glyph];
        const shapeWord = symbolCount === 1 ? shape : `${shape}s`;
        return `${COUNT_VALUE_LABELS[card.count]} ${fill} ${color} ${shapeWord}`;
    });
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
    aria-label={ariaLabel}
    tabindex={readonly ? -1 : undefined}
>
    <span class="pips" aria-hidden="true">
        {#each Array(symbolCount) as _, i (i)}
            <Pip glyph={card.glyph} hue={card.hue} fill={card.fill} {sizePx} />
        {/each}
    </span>
    {#if selected && size === 'normal'}
        <span class="check-badge" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 16 16">
                <path
                    d="M3.2 8.2 L6.6 11.6 L12.8 4.4"
                    fill="none"
                    stroke="#0A0E1A"
                    stroke-width="3.4"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                />
            </svg>
        </span>
    {/if}
</button>

<style>
    .card-tile {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 214px;
        padding: 0;
        border: none;
        border-radius: 20px;
        background: linear-gradient(180deg, #151c33, #10162a);
        box-shadow:
            inset 0 0 0 1px #243053,
            0 10px 22px rgba(0, 0, 0, 0.4);
        cursor: pointer;
        transition:
            transform 0.14s ease,
            box-shadow 0.14s ease,
            filter 0.14s ease;
        touch-action: manipulation;
    }

    .pips {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
    }

    .card-tile:hover:not(.disabled):not(.readonly) {
        filter: brightness(1.12);
    }

    .card-tile:focus-visible {
        outline: 3px solid #ffd166;
        outline-offset: 6px;
    }

    .card-tile.selected {
        background: linear-gradient(180deg, #1f2b4d, #16203d);
        transform: translateY(-6px) scale(1.03);
        box-shadow:
            0 0 0 3px #ffffff,
            0 0 0 8px rgba(69, 183, 255, 0.35),
            0 22px 44px rgba(69, 183, 255, 0.28);
        z-index: 1;
    }

    .check-badge {
        position: absolute;
        top: 10px;
        right: 10px;
        width: 26px;
        height: 26px;
        border-radius: 50%;
        background: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
    }

    .card-tile.claim-highlight {
        box-shadow:
            0 0 0 3px #ffffff,
            0 0 0 8px rgba(255, 209, 102, 0.35),
            0 10px 22px rgba(0, 0, 0, 0.4);
        z-index: 1;
    }

    .card-tile.claim-glow {
        box-shadow:
            0 0 0 3px #ffffff,
            0 0 0 8px rgba(255, 209, 102, 0.45),
            0 0 22px rgba(255, 209, 102, 0.4);
        transform: translateY(-4px) scale(1.02);
        z-index: 1;
    }

    .card-tile.hint-highlight {
        box-shadow:
            0 0 0 3px #6ee7a0,
            0 0 0 8px rgba(110, 231, 160, 0.3),
            0 0 18px rgba(110, 231, 160, 0.35);
        animation: hint-pulse 1.2s ease-in-out 2;
        z-index: 1;
    }

    @keyframes hint-pulse {
        0%,
        100% {
            filter: brightness(1);
        }
        50% {
            filter: brightness(1.15);
        }
    }

    .card-tile.mini {
        height: auto;
        aspect-ratio: 4 / 5;
        min-height: 0;
        border-radius: 8px;
        padding: 0.15rem;
    }

    .card-tile.mini .pips {
        gap: 2px;
    }

    .card-tile.disabled {
        opacity: 0.55;
        cursor: not-allowed;
    }

    .card-tile.readonly {
        cursor: default;
        pointer-events: none;
    }

    @media (prefers-reduced-motion: reduce) {
        .card-tile {
            transition:
                box-shadow 0.14s ease,
                filter 0.14s ease;
        }

        .card-tile.selected,
        .card-tile.claim-glow {
            transform: none;
        }

        .card-tile.hint-highlight {
            animation: none;
        }
    }
</style>
