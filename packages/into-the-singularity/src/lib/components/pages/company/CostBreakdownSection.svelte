<script lang="ts">
    import { PieChart } from 'shared-ui';
    import MetricTooltip from '$lib/components/MetricTooltip.svelte';
    import CurrencyAmount from '$lib/components/CurrencyAmount.svelte';

    interface Props {
        costBreakdownPieData: { labels: string[]; data: number[]; colors: string[]; total: number };
        formatCurrency: (value: number) => string;
    }

    let { costBreakdownPieData, formatCurrency }: Props = $props();
</script>

<div class="game-panel p-6">
    <h2 class="text-2xl font-bold mb-3 flex items-center gap-1">
        Daily Cost Breakdown
        <MetricTooltip text="Allocated budget and debt service: R&D, Marketing, Lobbying, Engineering, Manufacturing, Debt Service. Matches your allocation sliders." />
    </h2>
    <div class="flex items-center gap-2 mb-2">
        <span class="text-lg font-semibold text-white"><CurrencyAmount value={formatCurrency(costBreakdownPieData.total)} />/day</span>
        <span class="text-sm text-gray-400 flex items-center gap-1">
            Daily cost (allocated + debt)
            <MetricTooltip text="Allocated budget and debt service: R&D, Marketing, Lobbying, Engineering, Manufacturing, Debt Service. Matches your allocation sliders." />
        </span>
    </div>
    {#if costBreakdownPieData.total > 0}
        <PieChart
            title="Cost breakdown"
            labels={costBreakdownPieData.labels}
            data={costBreakdownPieData.data}
            colors={costBreakdownPieData.colors}
            height="280px"
            valueFormat={(value) => formatCurrency(value)}
        />
    {/if}
    {#if costBreakdownPieData.data.length === 0}
        <div class="text-center text-gray-400 py-8">No cost data</div>
    {/if}
</div>
