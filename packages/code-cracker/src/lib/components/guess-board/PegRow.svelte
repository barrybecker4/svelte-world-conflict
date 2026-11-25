<script lang="ts">
    import { PALETTE, colorName } from '#lib/game/constants.js';
    import type { ColorIndex, PegMark, ScoringMode } from '#lib/game/types.js';

    interface Props {
        pegs: ColorIndex[];
        pegMarks?: PegMark[] | null;
        scoringMode?: ScoringMode;
        size?: 'sm' | 'md';
        celebrate?: boolean;
    }

    let { pegs, pegMarks = null, scoringMode = 'traditional', size = 'md', celebrate = false }: Props = $props();
</script>

<div
    class="row"
    class:sm={size === 'sm'}
    class:celebrate
    role="img"
    aria-label={pegs.map(colorName).join(', ')}
    data-testid="peg-row"
>
    {#each pegs as color, i (i)}
        {@const mark = scoringMode === 'easy' && pegMarks ? pegMarks[i] : 'none'}
        <span
            class="peg"
            class:black={mark === 'black'}
            class:white={mark === 'white'}
            style={`background:${PALETTE[color] ?? '#666'}`}
            title={colorName(color)}
        ></span>
    {/each}
</div>

<style>
    .row {
        display: flex;
        gap: 0.35rem;
        align-items: center;
        flex-shrink: 0;
    }
    .peg {
        width: var(--peg-size, 1.75rem);
        height: var(--peg-size, 1.75rem);
        border-radius: 999px;
        border: 3px solid transparent;
        box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.35);
        flex-shrink: 0;
    }
    .sm .peg {
        width: var(--peg-size-sm, 1.15rem);
        height: var(--peg-size-sm, 1.15rem);
        border-width: 2px;
    }
    .peg.black {
        border-color: #0a0a0a;
    }
    .peg.white {
        border-color: #f8fafc;
    }
    .row.celebrate .peg {
        animation: peg-glow 0.7s ease-in-out 3;
    }
    @keyframes peg-glow {
        0%,
        100% {
            box-shadow:
                inset 0 0 0 1px rgb(0 0 0 / 0.35),
                0 0 0 0 rgb(74 222 128 / 0);
        }
        50% {
            box-shadow:
                inset 0 0 0 1px rgb(0 0 0 / 0.35),
                0 0 12px 3px rgb(74 222 128 / 0.75);
        }
    }
</style>
