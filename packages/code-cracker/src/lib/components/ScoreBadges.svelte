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
    }
    .badge {
        min-width: 1.5rem;
        height: 1.5rem;
        padding: 0 0.35rem;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 0.75rem;
        font-weight: 700;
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
