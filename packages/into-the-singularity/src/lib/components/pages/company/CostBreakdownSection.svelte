<script lang="ts">
    import type { Company, MacroState } from '$lib/game/types';
    import { getPurchasingPowerTooltipSentence } from '$lib/game/company/purchasingPower';
    import { PieChart } from 'shared-ui';
    import { MetricTooltip, CurrencyAmount, ComparisonValueTooltip } from 'shared-ui';
    import {
        sortCompaniesForComparison,
        comparisonRowsDailyCostTotal
    } from '$lib/client/companyComparisonRows';

    interface Props {
        costBreakdownPieData: { labels: string[]; data: number[]; colors: string[]; total: number };
        formatCurrency: (value: number) => string;
        macro?: MacroState | null;
        allCompanies?: Company[];
        viewerFounderId?: string | null;
    }

    let {
        costBreakdownPieData,
        formatCurrency,
        macro = null,
        allCompanies = undefined,
        viewerFounderId = null
    }: Props = $props();

    const showComparison = $derived((allCompanies?.length ?? 0) > 1);
    const sorted = $derived(
        sortCompaniesForComparison(allCompanies ?? [], viewerFounderId ?? null)
    );

    const headingTooltip = $derived.by(() => {
        const base =
            'Daily cost by budget allocation: R&D, Marketing, Engineering, Manufacturing, Debt Service, and Taxes.';
        return macro ? `${base} ${getPurchasingPowerTooltipSentence(macro)}` : base;
    });

    const sublineTooltip = $derived.by(() => {
        const base = 'Budget allocations (R&D/Marketing/Engineering/Manufacturing), Debt Service, and Taxes.';
        return macro ? `${base} ${getPurchasingPowerTooltipSentence(macro)}` : base;
    });

    const currencyScaleMode = $derived(macro?.monetaryStandard === 'bitcoin' ? ('compact' as const) : ('usdFiat' as const));
</script>

<div class="game-panel p-4">
    <div class="flex flex-col gap-2 mb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <h2 class="text-xl font-bold flex items-center gap-1 shrink-0">
            Daily Cost Breakdown
            <MetricTooltip text={headingTooltip} />
        </h2>
        <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 sm:justify-end sm:text-right">
            <span class="text-base font-semibold text-white whitespace-nowrap inline-flex items-baseline gap-0">
                {#if showComparison}
                    <ComparisonValueTooltip
                        title="Daily cost (total)"
                        rows={comparisonRowsDailyCostTotal(sorted, viewerFounderId, formatCurrency)}
                        triggerClass="cursor-help border-b border-dotted border-gray-400 border-opacity-50"
                    >
                        <CurrencyAmount
                            value={formatCurrency(costBreakdownPieData.total)}
                            scaleAmount={costBreakdownPieData.total}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    </ComparisonValueTooltip>
                {:else}
                    <CurrencyAmount
                        value={formatCurrency(costBreakdownPieData.total)}
                        scaleAmount={costBreakdownPieData.total}
                        scaleTooltipMode={currencyScaleMode}
                    />
                {/if}
                <span class="ml-0.5">/day</span>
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
