<script lang="ts">
    import type { ScoreCounts } from '#lib/game/types.js';

    interface Props {
        counts: ScoreCounts;
    }

    let { counts }: Props = $props();
</script>

<div class="badges" data-testid="score-badges">
    {#if counts.black === 0 && counts.white === 0}
        <span class="none" title="No colors correct">no colors correct</span>
    {:else}
        {#if counts.black > 0}
            <span class="badge black" title="Correct color and position">{counts.black}</span>
        {/if}
        {#if counts.white > 0}
            <span class="badge white" title="Correct color, wrong position">{counts.white}</span>
        {/if}
    {/if}
</div>

<style>
    .badges {
        display: flex;
        gap: 0.35rem;
        align-items: center;
        flex-shrink: 0;
    }
    .badge {
        --badge-size: calc(var(--peg-size, 1.75rem) * var(--badge-peg-ratio, 0.85));
        min-width: var(--badge-size);
        height: var(--badge-size);
        padding: 0 0.35rem;
        border-radius: 0.2rem;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: max(0.65rem, calc(var(--badge-size) * 0.5));
        font-weight: 700;
        flex-shrink: 0;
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
