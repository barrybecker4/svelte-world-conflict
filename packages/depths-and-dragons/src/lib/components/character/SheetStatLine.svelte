<script lang="ts">
    import { MetricTooltip } from 'shared-ui';

    interface Props {
        label?: string;
        value: string;
        tooltip: string;
    }

    let { label, value, tooltip }: Props = $props();
</script>

<li class="flex items-baseline gap-1 text-stone-400">
    {#if label}
        <MetricTooltip text={tooltip}>
            {#snippet children()}
                <span class="cursor-help underline decoration-stone-500 decoration-dotted">{label}:</span>
            {/snippet}
        </MetricTooltip>
        <span class="text-stone-300 tabular-nums">{value}</span>
    {:else}
        <MetricTooltip text={tooltip}>
            {#snippet children()}
                <span class="cursor-help text-stone-300 tabular-nums underline decoration-stone-500 decoration-dotted"
                    >{value}</span
                >
            {/snippet}
        </MetricTooltip>
    {/if}
</li>
