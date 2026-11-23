<script lang="ts">
    import type { ScoreCounts } from '#lib/game/types.js';

    interface Props {
        counts: ScoreCounts;
    }

    let { counts }: Props = $props();

    const label = $derived(`${counts.black} right color and spot, ${counts.white} right color in the wrong spot`);
</script>

<div class="badges" data-testid="score-badges" role="img" aria-label={label} title={label}>
    <span class="badge black" class:zero={counts.black === 0} data-testid="score-black">{counts.black}</span>
    <span class="badge white" class:zero={counts.white === 0} data-testid="score-white">{counts.white}</span>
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
    .badge.zero {
        opacity: 0.3;
    }
</style>
