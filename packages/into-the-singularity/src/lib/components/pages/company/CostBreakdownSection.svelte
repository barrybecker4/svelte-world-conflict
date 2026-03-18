<script lang="ts">
    import { PieChart } from 'shared-ui';
    import { MetricTooltip, CurrencyAmount } from 'shared-ui';

    interface Props {
        costBreakdownPieData: { labels: string[]; data: number[]; colors: string[]; total: number };
        formatCurrency: (value: number) => string;
    }

    let { costBreakdownPieData, formatCurrency }: Props = $props();
</script>

<div class="game-panel p-4">
    <h2 class="text-xl font-bold mb-2 flex items-center gap-1">
        Daily Cost Breakdown
        <MetricTooltip text="Allocated budget, debt service, and corporate taxes: R&D, Marketing, Engineering, Manufacturing, Debt Service, Taxes. Matches your allocation sliders plus any corporate tax owed." />
    </h2>
    <div class="flex items-center gap-2 mb-1.5">
        <span class="text-base font-semibold text-white"><CurrencyAmount value={formatCurrency(costBreakdownPieData.total)} />/day</span>
        <span class="text-xs text-gray-400 flex items-center gap-1">
            Daily cost (allocated + debt + taxes)
            <MetricTooltip text="Allocated budget and debt service plus corporate taxes: R&D, Marketing, Engineering, Manufacturing, Debt Service, Taxes." />
        </span>
    </div>
    {#if costBreakdownPieData.data.length > 0}
        <PieChart
            title="Cost breakdown"
            labels={costBreakdownPieData.labels}
            data={costBreakdownPieData.data}
            colors={costBreakdownPieData.colors}
            height="280px"
            animate={false}
            valueFormat={(value) => formatCurrency(value)}
        />
    {:else}
        <div class="text-center text-gray-400 py-8">No cost data</div>
    {/if}
</div>
