<script lang="ts">
    import type { Company, MacroState } from '#lib/game/types.js';
    import {
        getSharePriceTooltipCoreExplanation,
        getSharePriceMonetaryTooltipSupplement
    } from '#lib/game/company/purchasingPower.js';
    import type { TimePeriod } from '#lib/game/macro/macroHistory.js';
    import type { Dataset, VerticalChartMarker } from 'shared-ui';
    import { LineChart } from 'shared-ui';
    import { MetricTooltip, CurrencyAmount, CashAmountSlider, ComparisonValueTooltip } from 'shared-ui';
    import { sortCompaniesForComparison, comparisonRowsSharePrice } from '#lib/client/companyComparisonRows.js';

    import { MIN_SHARES_OUTSTANDING } from '#lib/game/constants/gameConstants.js';
    import { formatCompactCurrency } from '#lib/utils/compactNumberFormatting.js';

    interface Props {
        selectedCompany: Company;
        timePeriod: TimePeriod;
        onTimePeriodChange: (period: TimePeriod) => void;
        sharePriceChartData: { labels: string[]; datasets: Dataset[] };
        verticalMarkers?: VerticalChartMarker[];
        formatSharePrice: (amount: number | null | undefined) => string;
        formatCurrency: (amount: number | null | undefined) => string;
        isEditable: boolean;
        showBuyback?: boolean;
        buybackAmount?: number;
        onBuybackAmountChange?: (value: number) => void;
        maxBuybackAmount?: number | undefined;
        buybackPreview?: { error?: string; sharesRetired?: number; newPrice?: number; valid?: boolean } | null;
        buybackError?: string | null;
        isBuybackSubmitting?: boolean;
        onExecuteBuyback?: () => void;
        /** Game clock for Bitcoin tooltip baselines; omit to skip monetary supplement. */
        macro?: MacroState | null;
        currentDate?: Date | null;
        allCompanies?: Company[];
        viewerFounderId?: string | null;
    }

    let {
        selectedCompany,
        timePeriod,
        onTimePeriodChange,
        sharePriceChartData,
        verticalMarkers = [],
        formatSharePrice,
        formatCurrency,
        isEditable,
        showBuyback = false,
        buybackAmount = 0,
        onBuybackAmountChange,
        maxBuybackAmount,
        buybackPreview = null,
        buybackError = null,
        isBuybackSubmitting = false,
        onExecuteBuyback,
        macro = null,
        currentDate = null,
        allCompanies = undefined,
        viewerFounderId = null
    }: Props = $props();

    const showComparison = $derived((allCompanies?.length ?? 0) > 1);
    const sorted = $derived(sortCompaniesForComparison(allCompanies ?? [], viewerFounderId ?? null));

    const stockPriceCurrentTooltip = $derived.by(() => {
        let t = getSharePriceTooltipCoreExplanation(selectedCompany, macro ?? null);
        if (macro && currentDate && macro.monetaryStandard === 'bitcoin') {
            t +=
                ' ' +
                getSharePriceMonetaryTooltipSupplement(selectedCompany, macro, currentDate, p => formatSharePrice(p));
        }
        if (showBuyback) {
            t += ' Use Stock Buyback to reduce shares and raise the price.';
        }
        return t;
    });

    const stockChartDualAxisTooltip =
        'History spans Bitcoin standard transition: USD share price before transition and BTC after, with two axes when both units appear.';

    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const currencyScaleMode = $derived(isBitcoinStandard ? ('compact' as const) : ('usdFiat' as const));
</script>

<div class="game-panel p-4">
    <div class="mb-2 flex items-center justify-between">
        <h2 class="flex items-center gap-1 text-xl font-bold">
            Stock Price
            {#if sharePriceChartData.datasets.length === 2}
                <MetricTooltip text={stockChartDualAxisTooltip} />
            {/if}
        </h2>
        <div class="flex items-center gap-3">
            <div class="flex items-center text-xs text-gray-400">
                Current:
                <span class="ml-2 inline-flex items-baseline text-base font-semibold text-white">
                    {#if showComparison}
                        <ComparisonValueTooltip
                            title="Share price"
                            rows={comparisonRowsSharePrice(sorted, viewerFounderId, formatSharePrice)}
                            triggerClass="cursor-help border-b border-dotted border-gray-400 border-opacity-50"
                        >
                            <CurrencyAmount
                                value={formatSharePrice(selectedCompany.sharePrice)}
                                scaleAmount={selectedCompany.sharePrice}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </ComparisonValueTooltip>
                    {:else}
                        <CurrencyAmount
                            value={formatSharePrice(selectedCompany.sharePrice)}
                            scaleAmount={selectedCompany.sharePrice}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    {/if}
                </span>
                <MetricTooltip text={stockPriceCurrentTooltip} />
            </div>
            <div class="flex gap-2">
                <button
                    class="rounded px-3 py-1 text-sm transition-colors {timePeriod === 'month'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                    onclick={() => onTimePeriodChange('month')}
                >
                    Last Month
                </button>
                <button
                    class="rounded px-3 py-1 text-sm transition-colors {timePeriod === 'year'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                    onclick={() => onTimePeriodChange('year')}
                >
                    Last Year
                </button>
                <button
                    class="rounded px-3 py-1 text-sm transition-colors {timePeriod === '5years'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                    onclick={() => onTimePeriodChange('5years')}
                >
                    Last 5 Years
                </button>
            </div>
        </div>
    </div>
    {#if sharePriceChartData.labels.length > 0}
        <LineChart
            title="Share Price Over Time"
            labels={sharePriceChartData.labels}
            datasets={sharePriceChartData.datasets}
            height="150px"
            animate={false}
            yAxisFormat={sharePriceChartData.datasets.length === 2
                ? v => formatCompactCurrency(v)
                : v => formatSharePrice(v)}
            rightAxisFormat={sharePriceChartData.datasets.length === 2 ? v => formatSharePrice(v) : undefined}
            showLegend={sharePriceChartData.datasets.length === 2}
            tension={0}
            {verticalMarkers}
        />
    {/if}
    {#if sharePriceChartData.labels.length === 0}
        <div class="py-8 text-center text-gray-400">No share price data available</div>
    {/if}

    {#if showBuyback && isEditable && selectedCompany.status === 'active' && selectedCompany.sharePrice > 0}
        <div class="mt-6 border-t border-gray-700 pt-6">
            <h3 class="mb-3 flex items-center gap-1 text-lg font-semibold">
                Stock Buyback
                <MetricTooltip
                    text="Spend cash to repurchase and retire shares. Reduces shares outstanding and raises the price per share."
                />
            </h3>
            <div class="flex flex-wrap items-end gap-4">
                <div class="min-w-[200px] flex-1">
                    <CashAmountSlider
                        id="buyback-amount"
                        label="Amount to spend"
                        cashBalance={selectedCompany.cash}
                        value={buybackAmount}
                        onValueChange={onBuybackAmountChange ?? (() => {})}
                        {formatCurrency}
                        maxAmountOverride={maxBuybackAmount}
                        scaleTooltipMode={currencyScaleMode}
                    />
                </div>
                {#if buybackPreview}
                    {#if buybackPreview.error}
                        <p class="text-sm text-amber-400">{buybackPreview.error}</p>
                    {/if}
                    {#if buybackPreview.sharesRetired != null && buybackPreview.newPrice != null}
                        <p class="text-sm text-gray-400">
                            Retires {buybackPreview.sharesRetired.toLocaleString()} shares. New price: <CurrencyAmount
                                value={formatSharePrice(buybackPreview.newPrice)}
                                scaleAmount={buybackPreview.newPrice}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </p>
                    {/if}
                {/if}
                <button
                    class="rounded bg-amber-600 px-4 py-2 font-medium hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={isBuybackSubmitting ||
                        buybackAmount <= 0 ||
                        !buybackPreview?.valid ||
                        !!buybackPreview?.error}
                    onclick={() => onExecuteBuyback?.()}
                >
                    {isBuybackSubmitting ? 'Executing...' : 'Execute Buyback'}
                </button>
            </div>
            {#if buybackError}
                <p class="mt-2 text-sm text-red-400">{buybackError}</p>
            {/if}
            <p class="mt-2 text-xs text-gray-500">
                Max: <CurrencyAmount
                    value={formatCurrency(selectedCompany.cash)}
                    scaleAmount={selectedCompany.cash}
                    scaleTooltipMode={currencyScaleMode}
                />. Min shares after buyback: {MIN_SHARES_OUTSTANDING.toLocaleString()}.
            </p>
        </div>
    {/if}
</div>
