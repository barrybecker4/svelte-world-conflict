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
                <span class="cursor-help underline decoration-dotted decoration-stone-500">{label}:</span>
            {/snippet}
        </MetricTooltip>
        <span class="tabular-nums text-stone-300">{value}</span>
    {:else}
        <MetricTooltip text={tooltip}>
            {#snippet children()}
                <span
                    class="cursor-help tabular-nums text-stone-300 underline decoration-dotted decoration-stone-500"
                    >{value}</span
                >
            {/snippet}
        </MetricTooltip>
    {/if}
</li>
