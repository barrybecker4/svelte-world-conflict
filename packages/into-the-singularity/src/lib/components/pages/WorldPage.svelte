<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { macroState, formatGameDate, gameState, updateGameState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { LineChart } from 'shared-ui';
    import type { Dataset } from 'shared-ui';
    import { getHistoryForPeriod, type TimePeriod, type AggregatedDataPoint } from '$lib/game/macro/macroHistory';
    import { buildWorldCharts } from '$lib/game/macro/worldCharts';
    import { formatCurrency as formatCurrencyUtil, formatLargeCurrency, formatEnergyThroughputTwPerDay } from '$lib/utils/currencyFormatting';
    import { formatCompactNumber, formatCompactCurrency } from '$lib/utils/compactNumberFormatting';
    import { calculateAIWorkforcePercentage, getEffectiveLifeExpectancy } from '$lib/game/macro/macroIndicators';
    import { deserializeDate } from '$lib/game/utils/serializationUtils';
    import { MetricTooltip } from 'shared-ui';
    import { getMacroTooltip } from '$lib/game/utils/macroTooltipCopy';
    import { MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX } from '$lib/game/constants/gameConstants';
    import type { GameStateData, GameState } from '$lib/game/types';
    import {
        fetchMacroHistory,
        getChartCurrentDate,
        getChartMacroHistory,
        getRefreshIntervalMs,
        shouldStoreFetchedMacroHistory
    } from '$lib/composables/useMacroHistory';
    import { buildChartVerticalMarkers } from '$lib/game/charts/chartVerticalMarkers';

    let macro = $derived($macroState);
    let gameStateData = $derived($gameState);
    let mode = $derived($currencyMode);

    // Time period selector
    let timePeriod = $state<TimePeriod>('month');

    // Macro history from API (on-demand, period-based refresh). Fallback to broadcast data.
    let macroHistoryForCharts = $state<{ macroHistory: import('$lib/game/types').MacroHistoryEntry[]; currentDate: Date | string } | null>(null);
    let refreshIntervalId: ReturnType<typeof setInterval> | null = null;
    let lastBlackSwanCount = $state(-1);

    const chartMacroHistory = $derived(
        getChartMacroHistory(macroHistoryForCharts, gameStateData?.macroHistory ?? [])
    );
    const chartCurrentDate = $derived(
        getChartCurrentDate(macroHistoryForCharts, gameStateData?.currentDate)
    );

    // Reactive currency formatter - updates when mode changes
    let formatCurrency = $derived((amount: number | null | undefined) => formatCurrencyUtil(amount, macro, mode));

    // Window end = live game date so chart slides as time advances (not stale API currentDate)
    const chartWindowEndDate = $derived(deserializeDate(gameStateData?.currentDate ?? chartCurrentDate));

    // Get aggregated history data for selected time period
    let historyData = $derived(
        chartMacroHistory.length > 0 && macro
            ? getHistoryForPeriod(chartMacroHistory, timePeriod, chartWindowEndDate)
            : []
    );

    // Use real history when available; when macroHistory is empty at game start, show current
    // economic indicators as a single point so charts appear immediately without a page refresh
    let chartHistoryData = $derived.by((): AggregatedDataPoint[] => {
        if (historyData.length > 0) return historyData;
        if (!macro || !gameStateData) return [];
        const date = deserializeDate(gameStateData.currentDate);
        return [
            {
                date,
                indicators: {
                    gdpGrowthRate: macro.gdpGrowthRate,
                    globalGdp: macro.globalGdp ?? 100_000_000_000_000,
                    inflationRate: macro.inflationRate,
                    unemploymentRate: macro.unemploymentRate,
                    interestRate: macro.interestRate,
                    debtToGdp: macro.debtToGdp,
                    marketSentiment: macro.marketSentiment,
                    bitcoinAdoption: macro.bitcoinAdoption,
                    fiatConfidence: macro.fiatConfidence,
                    btcDeflationRate: macro.btcDeflationRate,
                    aiWorkforcePercentage: calculateAIWorkforcePercentage(macro),
                    assetPrices: {
                        stockIndex: macro.assetPrices?.stockIndex ?? 0,
                        bondIndex: macro.assetPrices?.bondIndex ?? 0,
                        gold: macro.assetPrices?.gold ?? 0,
                        bitcoin: macro.assetPrices?.bitcoin ?? 0,
                        realEstate: macro.assetPrices?.realEstate ?? 0
                    },
                    companySharePrices: {}
                },
                label: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
            }
        ];
    });

    const ECONOMIC_INDICATOR_CHART_HEIGHT = '150px';

    const worldCharts = $derived.by(() => buildWorldCharts({ historyData: chartHistoryData, macro }));

    const chartVerticalMarkers = $derived(
        buildChartVerticalMarkers({
            labels: worldCharts.gdpChartData.labels,
            chartHistoryData,
            chartWindowEnd: chartWindowEndDate,
            eventLog: gameStateData?.eventLog ?? [],
            macro
        })
    );

    let currentAIWorkforcePct = $derived(macro ? calculateAIWorkforcePercentage(macro) : 0);

    const gameId = $derived($page.params?.gameId ?? null);

    async function refetchMacroHistory() {
        if (!gameId) return;
        const result = await fetchMacroHistory(gameId);
        if (!result) return;
        if (!shouldStoreFetchedMacroHistory(macroHistoryForCharts, result)) return;
        macroHistoryForCharts = result;
    }

    function setupRefreshInterval() {
        if (refreshIntervalId) clearInterval(refreshIntervalId);
        if (!gameId || typeof setInterval === 'undefined') return;
        if (typeof document !== 'undefined' && document.hidden) return;
        const ms = getRefreshIntervalMs(timePeriod);
        refreshIntervalId = setInterval(() => {
            if (typeof document !== 'undefined' && document.hidden) return;
            refetchMacroHistory();
        }, ms);
    }

    function onVisibilityChange() {
        if (typeof document === 'undefined') return;
        if (document.hidden && refreshIntervalId) {
            clearInterval(refreshIntervalId);
            refreshIntervalId = null;
        } else if (!document.hidden && gameId) {
            setupRefreshInterval();
        }
    }

    onMount(() => {
        if (!gameId || typeof fetch === 'undefined' || (typeof document !== 'undefined' && document.hidden))
            return;
        fetch(`/api/game/${gameId}/state`, { cache: 'no-store' })
            .then((r) => (r.ok ? r.json() : null))
            .then((data: unknown) => {
                const d = data as { gameState?: GameStateData | GameState; gameId?: string } | null;
                if (d?.gameState) updateGameState(d.gameState, undefined, d.gameId ?? gameId ?? undefined);
            })
            .catch(() => {});
        refetchMacroHistory();
        setupRefreshInterval();
        document.addEventListener('visibilitychange', onVisibilityChange);
    });

    $effect(() => {
        timePeriod;
        if (gameId && refreshIntervalId !== null) setupRefreshInterval();
    });

    $effect(() => {
        const log = gameStateData?.eventLog ?? [];
        const blackSwanCount = log.filter((e: { type?: string }) => e.type === 'black_swan').length;
        if (lastBlackSwanCount >= 0 && blackSwanCount > lastBlackSwanCount) {
            refetchMacroHistory();
        }
        lastBlackSwanCount = blackSwanCount;
    });

    onDestroy(() => {
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange);
        if (refreshIntervalId) clearInterval(refreshIntervalId);
    });
</script>

{#if macro && gameStateData}
    <div class="flex flex-col">
        <div class="flex-shrink-0 mb-4 max-w-4xl">
            <h2 class="text-xl font-bold mb-4">World Economy</h2>

            <!-- Global Statistics -->
            <div class="game-panel p-4 mb-4">
                <h3 class="text-lg font-semibold mb-2">Global Statistics</h3>
                <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Global Population
                            <MetricTooltip text="Total human population worldwide. Population growth affects economic demand and market size." />
                        </div>
                        <div class="text-base font-semibold">{formatCompactNumber(macro.globalPopulation)}</div>
                    </div>
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Life Expectancy
                            <MetricTooltip text="Average number of years a person is expected to live. Advances in biotech and healthcare can increase life expectancy." />
                        </div>
                        <div class="text-base font-semibold">{getEffectiveLifeExpectancy(macro).toFixed(0)} years</div>
                    </div>
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Global AI Population
                            <MetricTooltip text="Total number of AI entities worldwide across all tiers. AI population growth reflects technological advancement and adoption." />
                        </div>
                        <div class="text-base font-semibold">{formatCompactNumber(macro.globalAIPopulation.total)}</div>
                    </div>
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Years Elapsed
                            <MetricTooltip text="Number of years that have passed since the start of the game. Time progression unlocks new technologies and changes economic conditions." />
                        </div>
                        <div class="text-base font-semibold">{macro.yearsElapsed}</div>
                    </div>
                </div>
            </div>

            <!-- Macro Indicators -->
            <div class="game-panel p-4">
                <h3 class="text-lg font-semibold mb-2">Economic Indicators</h3>
                <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Global GDP
                            <MetricTooltip text={getMacroTooltip('globalGdp', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">{formatLargeCurrency(
                            macro.monetaryStandard === 'bitcoin' && macro.globalGdpBtc != null
                                ? macro.globalGdpBtc
                                : (macro.globalGdp ?? 100_000_000_000_000),
                            macro, mode)}</div>
                    </div>
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            {macro.monetaryStandard === 'bitcoin' ? 'Real output growth' : 'GDP Growth Rate'}
                            <MetricTooltip text={getMacroTooltip('gdpGrowthRate', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">{(macro.gdpGrowthRate >= 1 ? (macro.gdpGrowthRate * 100).toFixed(0) : (macro.gdpGrowthRate * 100).toFixed(1))}%</div>
                    </div>
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Inflation
                            <MetricTooltip text={getMacroTooltip('inflation', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">
                            {macro.monetaryStandard === 'bitcoin'
                                ? `-${(macro.btcDeflationRate * 100).toFixed(1)}%`
                                : `+${(macro.inflationRate * 100).toFixed(1)}%`}
                        </div>
                    </div>
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Unemployment
                            <MetricTooltip text={getMacroTooltip('unemployment', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">{Math.min(100, Math.max(0, macro.unemploymentRate * 100)).toFixed(1)}%</div>
                    </div>
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Interest Rate
                            <MetricTooltip text="The base interest rate in the economy. Higher rates make borrowing more expensive and can slow economic growth, but also increase returns on savings and bonds." />
                        </div>
                        <div class="text-base font-semibold">{(macro.interestRate * 100).toFixed(1)}%</div>
                    </div>
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Debt/GDP
                            <MetricTooltip text={getMacroTooltip('debtToGdp', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">{(macro.debtToGdp * 100).toFixed(0)}%</div>
                    </div>
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Energy Throughput
                            <MetricTooltip text={getMacroTooltip('energyThroughput', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">{formatEnergyThroughputTwPerDay(macro.energyThroughputTwPerDay ?? 18)}</div>
                    </div>
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Median Home {macro.monetaryStandard === 'bitcoin' ? '(₿)' : ''}
                            <MetricTooltip text={getMacroTooltip('medianHomePrice', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">
                            {macro.monetaryStandard === 'bitcoin' && macro.medianHomePriceBtc != null
                                ? formatCurrencyUtil(macro.medianHomePriceBtc, macro, mode)
                                : (macro.assetPrices?.realEstate != null ? formatCurrencyUtil((macro.assetPrices.realEstate ?? 0) * MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX, macro, mode) : '—')}
                        </div>
                    </div>
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Market Sentiment
                            <MetricTooltip text="Overall investor confidence and market mood on a scale of 0-100. Higher sentiment boosts asset prices and company valuations." />
                        </div>
                        <div class="text-base font-semibold">{(macro.marketSentiment * 100).toFixed(0)}/100</div>
                    </div>
                    {#if macro.monetaryStandard !== 'bitcoin'}
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Bitcoin Adoption
                            <MetricTooltip text="The percentage of the global economy using Bitcoin as a monetary standard. Higher adoption accelerates the transition to Bitcoin standard." />
                        </div>
                        <div class="text-base font-semibold">{macro.bitcoinAdoption.toFixed(1)}%</div>
                    </div>
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Fiat Confidence
                            <MetricTooltip text="Public confidence in traditional fiat currency on a scale of 0-100. Lower confidence accelerates Bitcoin adoption and transition to Bitcoin standard." />
                        </div>
                        <div class="text-base font-semibold">{macro.fiatConfidence.toFixed(1)}/100</div>
                    </div>
                    {/if}
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Monetary Standard
                            <MetricTooltip text="The current monetary system: Fiat (traditional currency), Transitional (mixed system), or Bitcoin (hard money standard). Bitcoin standard causes deflation and changes economic dynamics." />
                        </div>
                        <div class="text-base font-semibold capitalize flex items-center gap-2">
                            {macro.monetaryStandard === 'bitcoin' ? '₿' : macro.monetaryStandard === 'transitional' ? '⚡' : '$'}
                            {macro.monetaryStandard}
                        </div>
                    </div>
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            AI Workforce %
                            <MetricTooltip text="The percentage of the global workforce that consists of AI employees. Higher percentages indicate greater automation and technological advancement." />
                        </div>
                        <div class="text-base font-semibold">{(currentAIWorkforcePct * 100).toFixed(1)}%</div>
                    </div>
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Political Stability
                            <MetricTooltip text="Measures societal and institutional stability on a scale of 0-100. Events and policy decisions can raise or lower it; low stability increases risk and can affect markets." />
                        </div>
                        <div class="text-base font-semibold">{Math.round(macro.politicalStability <= 1 ? macro.politicalStability * 100 : macro.politicalStability)}/100</div>
                    </div>
                    <div>
                        <div class="text-xs text-gray-400 flex items-center">
                            Fear Index
                            <MetricTooltip text="Market fear indicator 0-100; high values increase risk-off behavior and affect asset correlations. Events and crises can spike the fear index." />
                        </div>
                        <div class="text-base font-semibold">{Math.round(macro.fearIndex)}/100</div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Time Series Charts -->
        {#if chartHistoryData.length > 0}
            <div class="game-panel p-4 flex flex-col">
                <div class="flex items-center justify-between mb-2 flex-shrink-0">
                    <h3 class="text-lg font-semibold">Economic Indicators - Time Series</h3>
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

                <!-- Key forces remount when macro history grows so charts show new data (avoids stuck at 1-2 pts) -->
                {#key chartMacroHistory?.length ?? 0}
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3 auto-rows-min content-start">
                    <!-- GDP Growth / Real output growth -->
                    <div class="flex flex-col">
                        <LineChart
                            title={macro.monetaryStandard === 'bitcoin' ? 'Real output growth (%)' : 'GDP Growth Rate (%)'}
                            labels={worldCharts.gdpChartData.labels}
                            datasets={worldCharts.gdpChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => `${v.toFixed(1)}%`}
                            verticalMarkers={chartVerticalMarkers}
                        />
                    </div>

                    <!-- Global GDP -->
                    <div class="flex flex-col">
                        <LineChart
                            title={worldCharts.globalGdpChartData.datasets.length === 2
                                ? 'Global GDP'
                                : (macro.monetaryStandard === 'bitcoin' ? 'Global GDP (₿)' : 'Global GDP ($T)')}
                            labels={worldCharts.globalGdpChartData.labels}
                            datasets={worldCharts.globalGdpChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={worldCharts.globalGdpChartData.datasets.length === 2}
                            yAxisFormat={worldCharts.globalGdpChartData.datasets.length === 2
                                ? (v) => formatCompactCurrency(v * 1e12)
                                : (macro.monetaryStandard === 'bitcoin'
                                    ? (v) => '₿' + formatCompactNumber(v)
                                    : (v) => formatCompactCurrency(v * 1e12))}
                            rightAxisFormat={worldCharts.globalGdpChartData.datasets.length === 2
                                ? (v) => '₿' + formatCompactNumber(v)
                                : undefined}
                            verticalMarkers={chartVerticalMarkers}
                        />
                    </div>

                    <!-- Inflation Rate -->
                    <div class="flex flex-col">
                        <LineChart
                            title="Inflation Rate (%)"
                            labels={worldCharts.inflationChartData.labels}
                            datasets={worldCharts.inflationChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => `${v.toFixed(1)}%`}
                            verticalMarkers={chartVerticalMarkers}
                        />
                    </div>

                    <!-- Unemployment Rate -->
                    <div class="flex flex-col">
                        <LineChart
                            title="Unemployment Rate (%)"
                            labels={worldCharts.unemploymentChartData.labels}
                            datasets={worldCharts.unemploymentChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => `${v.toFixed(0)}%`}
                            verticalMarkers={chartVerticalMarkers}
                        />
                    </div>

                    <!-- Interest Rate -->
                    <div class="flex flex-col">
                        <LineChart
                            title="Interest Rate (%)"
                            labels={worldCharts.interestChartData.labels}
                            datasets={worldCharts.interestChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => `${v.toFixed(1)}%`}
                            verticalMarkers={chartVerticalMarkers}
                        />
                    </div>

                    <!-- Market Sentiment -->
                    <div class="flex flex-col">
                        <LineChart
                            title="Market Sentiment (0-100)"
                            labels={worldCharts.sentimentChartData.labels}
                            datasets={worldCharts.sentimentChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                            verticalMarkers={chartVerticalMarkers}
                        />
                    </div>

                    {#if macro.monetaryStandard !== 'bitcoin'}
                    <!-- Bitcoin Adoption -->
                    <div class="flex flex-col">
                        <LineChart
                            title="Bitcoin Adoption (%)"
                            labels={worldCharts.bitcoinChartData.labels}
                            datasets={worldCharts.bitcoinChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => `${v.toFixed(1)}%`}
                            verticalMarkers={chartVerticalMarkers}
                        />
                    </div>

                    <!-- Fiat Confidence -->
                    <div class="flex flex-col">
                        <LineChart
                            title="Fiat Confidence (0-100)"
                            labels={worldCharts.fiatChartData.labels}
                            datasets={worldCharts.fiatChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                            verticalMarkers={chartVerticalMarkers}
                        />
                    </div>
                    {/if}

                    <!-- AI Workforce Percentage -->
                    <div class="flex flex-col">
                        <LineChart
                            title="AI Workforce Percentage (%)"
                            labels={worldCharts.aiWorkforceChartData.labels}
                            datasets={worldCharts.aiWorkforceChartData.datasets}
                            height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => `${v.toFixed(1)}%`}
                            verticalMarkers={chartVerticalMarkers}
                        />
                    </div>
                </div>
                {/key}
            </div>
        {/if}
    </div>
{/if}
{#if !macro || !gameStateData}
    <div class="game-panel p-4">
        <div class="text-center text-gray-400">Loading world data...</div>
    </div>
{/if}
