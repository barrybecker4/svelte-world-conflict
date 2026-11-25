<script lang="ts">
    import type { ScoreCounts } from '#lib/game/types.js';
    import { scoreBadgeDisplay } from './scoreBadgeDisplay.js';

    interface Props {
        counts: ScoreCounts;
    }

    let { counts }: Props = $props();

    const display = $derived(scoreBadgeDisplay(counts));
    const label = $derived(`${counts.black} right color and spot, ${counts.white} right color in the wrong spot`);
</script>

<div class="badges" data-testid="score-badges" role="img" aria-label={label}>
    {#if display.kind === 'none'}
        <span class="none" title={display.title}>no colors correct</span>
    {:else}
        {#if display.black !== null}
            <span class="badge black" title={display.blackTitle} data-testid="score-black">{display.black}</span>
        {/if}
        {#if display.white !== null}
            <span class="badge white" title={display.whiteTitle} data-testid="score-white">{display.white}</span>
        {/if}
    {/if}
</div>

<style>
    .badges {
        display: flex;
        gap: var(--badges-gap, 0.35rem);
        align-items: center;
        flex-shrink: 0;
    }
    .badge {
        --badge-size: calc(var(--peg-size, 1.75rem) * var(--badge-peg-ratio, 0.85));
        width: var(--badge-size);
        height: var(--badge-size);
        border-radius: 0.2rem;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: max(0.65rem, calc(var(--badge-size) * 0.5));
        font-weight: 700;
        flex-shrink: 0;
        box-sizing: border-box;
    }
    .black {
        background: #0a0a0a;
        color: #f8fafc;
    }
    .white {
        background: #f8fafc;
        color: #0a0a0a;
        border: 1px solid #94a3b8;
    }
    .none {
        max-width: calc(
            2 * (var(--peg-size, 1.75rem) * var(--badge-peg-ratio, 0.85)) + var(--badges-gap, 0.35rem)
        );
        font-size: max(0.55rem, calc(var(--peg-size, 1.75rem) * var(--badge-peg-ratio, 0.85) * 0.28));
        font-weight: 600;
        line-height: 1.15;
        text-align: center;
        color: var(--color-text-muted, #64748b);
        white-space: normal;
        overflow-wrap: break-word;
    }
</style>
