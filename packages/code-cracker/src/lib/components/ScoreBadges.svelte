<script lang="ts">
    import type { ScoreCounts } from '#lib/game/types.js';

    interface Props {
        counts: ScoreCounts;
    }

    let { counts }: Props = $props();
</script>

<div class="badges" data-testid="score-badges">
    <span class="badge black" title="Correct color and position">{counts.black}</span>
    <span class="badge white" title="Correct color, wrong position">{counts.white}</span>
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
</style>
