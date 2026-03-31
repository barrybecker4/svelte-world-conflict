<script lang="ts">
    import type { MacroState } from '$lib/game/types';
    import { getPurchasingPowerTooltipSentence } from '$lib/game/company/purchasingPower';
    import { PieChart } from 'shared-ui';
    import { MetricTooltip, CurrencyAmount } from 'shared-ui';

    interface Props {
        costBreakdownPieData: { labels: string[]; data: number[]; colors: string[]; total: number };
        formatCurrency: (value: number) => string;
        macro?: MacroState | null;
    }

    let { costBreakdownPieData, formatCurrency, macro = null }: Props = $props();

    const headingTooltip = $derived.by(() => {
        const base =
            'Daily cost by budget allocation: R&D, Marketing, Engineering, Manufacturing, Debt Service, and Taxes.';
        return macro ? `${base} ${getPurchasingPowerTooltipSentence(macro)}` : base;
    });

    const sublineTooltip = $derived.by(() => {
        const base = 'Budget allocations (R&D/Marketing/Engineering/Manufacturing), Debt Service, and Taxes.';
        return macro ? `${base} ${getPurchasingPowerTooltipSentence(macro)}` : base;
    });
</script>

<div class="game-panel p-4">
    <h2 class="text-xl font-bold mb-2 flex items-center gap-1">
        Daily Cost Breakdown
        <MetricTooltip text={headingTooltip} />
    </h2>
    <div class="flex items-center gap-2 mb-1.5">
        <span class="text-base font-semibold text-white"><CurrencyAmount value={formatCurrency(costBreakdownPieData.total)} />/day</span>
        <span class="text-xs text-gray-400 flex items-center gap-1">
            Daily cost (all components)
            <MetricTooltip text={sublineTooltip} />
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
