<script lang="ts">
    import { macroState, formatGameDate, gameState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { LineChart } from 'shared-ui';
    import type { Dataset } from 'shared-ui';
    import { getHistoryForPeriod, type TimePeriod } from '$lib/game/macro/macroHistory';
    import { formatCurrency as formatCurrencyUtil } from '$lib/utils/currencyFormatting';
    import { calculateAIWorkforcePercentage } from '$lib/game/macro/macroIndicators';
    import MetricTooltip from '$lib/components/MetricTooltip.svelte';

    let macro = $derived($macroState);
    let state = $derived($gameState);
    let mode = $derived($currencyMode);

    // Time period selector
    let timePeriod = $state<TimePeriod>('month');

    // Reactive currency formatter - updates when mode changes
    let formatCurrency = $derived((amount: number | null | undefined) => formatCurrencyUtil(amount, macro, mode));

    // Get aggregated history data for selected time period
    let historyData = $derived(state && state.macroHistory && macro
        ? getHistoryForPeriod(state.macroHistory, timePeriod, state.currentDate)
        : []);

    const ECONOMIC_INDICATOR_CHART_HEIGHT = '150px';

    // Chart colors
    const CHART_COLORS = {
        gdp: '#3b82f6', // blue
        inflation: '#3b82f6', // blue
        unemployment: '#3b82f6', // blue
        interest: '#3b82f6', // blue
        sentiment: '#3b82f6', // blue
        bitcoin: '#3b82f6', // blue
        fiat: '#3b82f6', // blue
    };

    // Prepare chart data for each indicator
    let gdpChartData = $derived({
        labels: historyData.map(d => d.label),
        datasets: [{
            label: 'GDP Growth Rate',
            data: historyData.map(d => d.indicators.gdpGrowthRate * 100),
            color: CHART_COLORS.gdp
        }] as Dataset[]
    });

    let inflationChartData = $derived({
        labels: historyData.map(d => d.label),
        datasets: [{
            label: macro?.monetaryStandard === 'bitcoin' ? 'Deflation Rate' : 'Inflation Rate',
            data: historyData.map(d =>
                macro?.monetaryStandard === 'bitcoin'
                    ? -d.indicators.btcDeflationRate * 100
                    : d.indicators.inflationRate * 100
            ),
            color: CHART_COLORS.inflation
        }] as Dataset[]
    });

    let unemploymentChartData = $derived({
        labels: historyData.map(d => d.label),
        datasets: [{
            label: 'Unemployment Rate',
            data: historyData.map(d => d.indicators.unemploymentRate * 100),
            color: CHART_COLORS.unemployment
        }] as Dataset[]
    });

    let interestChartData = $derived({
        labels: historyData.map(d => d.label),
        datasets: [{
            label: 'Interest Rate',
            data: historyData.map(d => d.indicators.interestRate * 100),
            color: CHART_COLORS.interest
        }] as Dataset[]
    });

    let sentimentChartData = $derived({
        labels: historyData.map(d => d.label),
        datasets: [{
            label: 'Market Sentiment',
            data: historyData.map(d => d.indicators.marketSentiment * 100),
            color: CHART_COLORS.sentiment
        }] as Dataset[]
    });

    let bitcoinChartData = $derived({
        labels: historyData.map(d => d.label),
        datasets: [{
            label: 'Bitcoin Adoption',
            data: historyData.map(d => d.indicators.bitcoinAdoption),
            color: CHART_COLORS.bitcoin
        }] as Dataset[]
    });

    let fiatChartData = $derived({
        labels: historyData.map(d => d.label),
        datasets: [{
            label: 'Fiat Confidence',
            data: historyData.map(d => d.indicators.fiatConfidence),
            color: CHART_COLORS.fiat
        }] as Dataset[]
    });

    let aiWorkforceChartData = $derived({
        labels: historyData.map(d => d.label),
        datasets: [{
            label: 'AI Workforce Percentage',
            data: historyData.map(d => d.indicators.aiWorkforcePercentage * 100),
            color: CHART_COLORS.bitcoin // Reuse bitcoin color
        }] as Dataset[]
    });

    // Calculate current AI workforce percentage
    let currentAIWorkforcePct = $derived(macro ? calculateAIWorkforcePercentage(macro) : 0);
</script>

{#if macro && state}
    <div class="flex flex-col">
        <div class="flex-shrink-0 mb-6 max-w-4xl">
            <h2 class="text-2xl font-bold mb-6">World Economy</h2>

            <!-- Global Statistics -->
            <div class="game-panel p-6 mb-6">
                <h3 class="text-xl font-semibold mb-4">Global Statistics</h3>
                <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            Global Population
                            <MetricTooltip text="Total human population worldwide. Population growth affects economic demand and market size." />
                        </div>
                        <div class="text-lg font-semibold">{(macro.globalPopulation / 1_000_000_000).toFixed(2)}B</div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            Life Expectancy
                            <MetricTooltip text="Average number of years a person is expected to live. Advances in biotech and healthcare can increase life expectancy." />
                        </div>
                        <div class="text-lg font-semibold">{macro.lifeExpectancy.toFixed(0)} years</div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            Global AI Population
                            <MetricTooltip text="Total number of AI entities worldwide across all tiers. AI population growth reflects technological advancement and adoption." />
                        </div>
                        <div class="text-lg font-semibold">{(macro.globalAIPopulation.total / 1_000_000).toFixed(2)}M</div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            Years Elapsed
                            <MetricTooltip text="Number of years that have passed since the start of the game. Time progression unlocks new technologies and changes economic conditions." />
                        </div>
                        <div class="text-lg font-semibold">{macro.yearsElapsed}</div>
                    </div>
                </div>
            </div>

            <!-- Macro Indicators -->
            <div class="game-panel p-6">
                <h3 class="text-xl font-semibold mb-4">Economic Indicators</h3>
                <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            GDP Growth Rate
                            <MetricTooltip text="The annual growth rate of the global Gross Domestic Product. Higher GDP growth indicates a stronger economy and can boost company revenues." />
                        </div>
                        <div class="text-lg font-semibold">{(macro.gdpGrowthRate * 100).toFixed(1)}%</div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            {macro.monetaryStandard === 'bitcoin' ? 'Deflation' : 'Inflation'}
                            <MetricTooltip text={macro.monetaryStandard === 'bitcoin'
                                ? "The rate at which prices decrease under Bitcoin standard. Bitcoin's fixed supply causes deflation as the economy grows, making money more valuable over time."
                                : "The rate at which prices increase. Inflation erodes purchasing power, making money less valuable over time."} />
                        </div>
                        <div class="text-lg font-semibold">
                            {macro.monetaryStandard === 'bitcoin'
                                ? `-${(macro.btcDeflationRate * 100).toFixed(1)}%`
                                : `+${(macro.inflationRate * 100).toFixed(1)}%`}
                        </div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            Unemployment
                            <MetricTooltip text="The percentage of the workforce that is unemployed. High unemployment can reduce consumer spending and economic growth." />
                        </div>
                        <div class="text-lg font-semibold">{(macro.unemploymentRate * 100).toFixed(1)}%</div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            Interest Rate
                            <MetricTooltip text="The base interest rate in the economy. Higher rates make borrowing more expensive and can slow economic growth, but also increase returns on savings and bonds." />
                        </div>
                        <div class="text-lg font-semibold">{(macro.interestRate * 100).toFixed(1)}%</div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            Market Sentiment
                            <MetricTooltip text="Overall investor confidence and market mood on a scale of 0-100. Higher sentiment boosts asset prices and company valuations." />
                        </div>
                        <div class="text-lg font-semibold">{(macro.marketSentiment * 100).toFixed(0)}/100</div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            Bitcoin Adoption
                            <MetricTooltip text="The percentage of the global economy using Bitcoin as a monetary standard. Higher adoption accelerates the transition to Bitcoin standard." />
                        </div>
                        <div class="text-lg font-semibold">{macro.bitcoinAdoption.toFixed(1)}%</div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            Fiat Confidence
                            <MetricTooltip text="Public confidence in traditional fiat currency on a scale of 0-100. Lower confidence accelerates Bitcoin adoption and transition to Bitcoin standard." />
                        </div>
                        <div class="text-lg font-semibold">{macro.fiatConfidence.toFixed(1)}/100</div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            Monetary Standard
                            <MetricTooltip text="The current monetary system: Fiat (traditional currency), Transitional (mixed system), or Bitcoin (hard money standard). Bitcoin standard causes deflation and changes economic dynamics." />
                        </div>
                        <div class="text-lg font-semibold capitalize flex items-center gap-2">
                            {macro.monetaryStandard === 'bitcoin' ? '₿' : macro.monetaryStandard === 'transitional' ? '⚡' : '$'}
                            {macro.monetaryStandard}
                        </div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            AI Workforce %
                            <MetricTooltip text="The percentage of the global workforce that consists of AI employees. Higher percentages indicate greater automation and technological advancement." />
                        </div>
                        <div class="text-lg font-semibold">{(currentAIWorkforcePct * 100).toFixed(1)}%</div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Time Series Charts -->
        {#if historyData.length > 0}
            <div class="game-panel p-6 flex flex-col">
                <div class="flex items-center justify-between mb-4 flex-shrink-0">
                    <h3 class="text-xl font-semibold">Economic Indicators - Time Series</h3>
                    <div class="flex gap-2">
                        <button
                            class="px-3 py-1 rounded text-sm transition-colors {timePeriod === 'month' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                            onclick={() => timePeriod = 'month'}
                        >
                            Last Month
                        </button>
                        <button
                            class="px-3 py-1 rounded text-sm transition-colors {timePeriod === 'year' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                            onclick={() => timePeriod = 'year'}
                        >
                            Last Year
                        </button>
                        <button
                            class="px-3 py-1 rounded text-sm transition-colors {timePeriod === '5years' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                            onclick={() => timePeriod = '5years'}
                        >
                            Last 5 Years
                        </button>
                    </div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-3 auto-rows-min content-start">
                    <!-- GDP Growth Rate -->
                    <div class="flex flex-col">
                        <LineChart
                            title="GDP Growth Rate (%)"
                            labels={gdpChartData.labels}
                            datasets={gdpChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => `${v.toFixed(1)}%`}
                        />
                    </div>

                    <!-- Inflation/Deflation Rate -->
                    <div class="flex flex-col">
                        <LineChart
                            title={macro.monetaryStandard === 'bitcoin' ? 'Deflation Rate (%)' : 'Inflation Rate (%)'}
                            labels={inflationChartData.labels}
                            datasets={inflationChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => `${v.toFixed(1)}%`}
                        />
                    </div>

                    <!-- Unemployment Rate -->
                    <div class="flex flex-col">
                        <LineChart
                            title="Unemployment Rate (%)"
                            labels={unemploymentChartData.labels}
                            datasets={unemploymentChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => `${v.toFixed(0)}%`}
                        />
                    </div>

                    <!-- Interest Rate -->
                    <div class="flex flex-col">
                        <LineChart
                            title="Interest Rate (%)"
                            labels={interestChartData.labels}
                            datasets={interestChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => `${v.toFixed(1)}%`}
                        />
                    </div>

                    <!-- Market Sentiment -->
                    <div class="flex flex-col">
                        <LineChart
                            title="Market Sentiment (0-100)"
                            labels={sentimentChartData.labels}
                            datasets={sentimentChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                        />
                    </div>

                    <!-- Bitcoin Adoption -->
                    <div class="flex flex-col">
                        <LineChart
                            title="Bitcoin Adoption (%)"
                            labels={bitcoinChartData.labels}
                            datasets={bitcoinChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => `${v.toFixed(1)}%`}
                        />
                    </div>

                    <!-- Fiat Confidence -->
                    <div class="flex flex-col">
                        <LineChart
                            title="Fiat Confidence (0-100)"
                            labels={fiatChartData.labels}
                            datasets={fiatChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                        />
                    </div>

                    <!-- AI Workforce Percentage -->
                    <div class="flex flex-col">
                        <LineChart
                            title="AI Workforce Percentage (%)"
                            labels={aiWorkforceChartData.labels}
                            datasets={aiWorkforceChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => `${v.toFixed(1)}%`}
                        />
                    </div>
                </div>
            </div>
        {/if}
    </div>
{:else}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading world data...</div>
    </div>
{/if}
