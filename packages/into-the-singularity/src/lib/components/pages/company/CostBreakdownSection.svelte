<script lang="ts">
    import type { Company, MacroState } from '#lib/game/types.js';
    import { getPurchasingPowerTooltipSentence } from '#lib/game/company/purchasingPower.js';
    import { PieChart } from 'shared-ui';
    import { MetricTooltip, CurrencyAmount, ComparisonValueTooltip } from 'shared-ui';
    import { sortCompaniesForComparison, comparisonRowsDailyCostTotal } from '#lib/client/companyComparisonRows.js';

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
    const sorted = $derived(sortCompaniesForComparison(allCompanies ?? [], viewerFounderId ?? null));

    const headingTooltip = $derived.by(() => {
        const base =
            'Slices add up to headline daily cost. R&D, marketing, engineering, and manufacturing split discretionary spend plus payroll, AI services, and infrastructure using your weekly slider weights (relative weights when the four do not sum to 100%). Debt service and taxes are separate slices.';
        return macro ? `${base} ${getPurchasingPowerTooltipSentence(macro)}` : base;
    });

    const sublineTooltip = $derived.by(() => {
        const base =
            'Fixed people and platform costs are merged into the four function slices in proportion to your weekly budget percentages; debt and taxes stay separate.';
        return macro ? `${base} ${getPurchasingPowerTooltipSentence(macro)}` : base;
    });

    const currencyScaleMode = $derived(
        macro?.monetaryStandard === 'bitcoin' ? ('compact' as const) : ('usdFiat' as const)
    );
</script>

<div class="game-panel p-4">
    <div class="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <h2 class="flex shrink-0 items-center gap-1 text-xl font-bold">
            Daily Cost Breakdown
            <MetricTooltip text={headingTooltip} />
        </h2>
        <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 sm:justify-end sm:text-right">
            <span class="inline-flex items-baseline gap-0 text-base font-semibold whitespace-nowrap text-white">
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
            <span class="flex items-center gap-1 text-xs text-gray-400">
                Share of total daily cost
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
            valueFormat={value => formatCurrency(value)}
        />
    {:else}
        <div class="py-8 text-center text-gray-400">No cost data</div>
    {/if}
</div>
