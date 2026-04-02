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
    <div class="flex flex-col gap-2 mb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <h2 class="text-xl font-bold flex items-center gap-1 shrink-0">
            Daily Cost Breakdown
            <MetricTooltip text={headingTooltip} />
        </h2>
        <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 sm:justify-end sm:text-right">
            <span class="text-base font-semibold text-white whitespace-nowrap">
                <CurrencyAmount value={formatCurrency(costBreakdownPieData.total)} />/day
            </span>
            <span class="text-xs text-gray-400 flex items-center gap-1">
                Daily cost (all components)
                <MetricTooltip text={sublineTooltip} />
            </span>
        </div>
    </div>
    {#if costBreakdownPieData.data.length > 0}
        <PieChart
            labels={costBreakdownPieData.labels}
            data={costBreakdownPieData.data}
            colors={costBreakdownPieData.colors}
            pieSize={200}
            animate={false}
            valueFormat={(value) => formatCurrency(value)}
        />
    {:else}
        <div class="text-center text-gray-400 py-8">No cost data</div>
    {/if}
</div>
