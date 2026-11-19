<script lang="ts">
    import type { YoYVisible } from '#lib/game/macro/worldMetricYoY.js';

    interface Props {
        yoy: YoYVisible;
    }

    let { yoy }: Props = $props();
</script>

{#if yoy.kind === 'arrow'}
    <span
        class="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium tabular-nums {yoy.sentiment === 'good'
            ? 'text-green-400'
            : 'text-red-400'}"
        aria-label={yoy.ariaLabel}
    >
        <span aria-hidden="true">{yoy.direction === 'up' ? '↑' : '↓'}</span>
        <span>{yoy.text}</span>
    </span>
{:else if yoy.kind === 'neutral'}
    <span class="text-xs text-gray-400 tabular-nums" aria-label={yoy.ariaLabel}>{yoy.text}</span>
{/if}
