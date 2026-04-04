<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { LineChart } from 'shared-ui';
    import { getHistoryForPeriod, type TimePeriod, type AggregatedDataPoint } from '$lib/game/macro/macroHistory';
    import { buildSyntheticMacroHistorySeries } from '$lib/game/macro/syntheticMacroHistoryPoint';
    import {
        buildAllMarketChartDatas,
        getChartLabelsWithNow,
        MARKET_TIME_SERIES_CHART_HEIGHT_PX
    } from '$lib/game/macro/marketsChartData';
    import { deserializeDate } from '$lib/game/utils/serializationUtils';
    import { formatChartBitcoin } from '$lib/game/utils/currencyDisplay';
    import { formatChartCurrency } from '$lib/utils/compactNumberFormatting';
    import {
        getChartCurrentDate,
        getChartMacroHistory,
        useMacroHistoryPageSync
    } from '$lib/composables/useMacroHistory';
    import { buildChartVerticalMarkers } from '$lib/game/charts/chartVerticalMarkers';
    import type { GameState, MacroState } from '$lib/game/types';
    import MarketCurrentPricesGrid from './MarketCurrentPricesGrid.svelte';

    interface Props {
        gameId: string | null;
        macro: MacroState;
        gameState: GameState | null | undefined;
        formatCurrency: (amount: number | null | undefined) => string;
    }

    let { gameId, macro, gameState, formatCurrency }: Props = $props();

    let timePeriod = $state<TimePeriod>('year');

    let macroHistoryForCharts = $state<{
        macroHistory: import('$lib/game/types').MacroHistoryEntry[];
        currentDate: Date | string;
    } | null>(null);
    let refreshIntervalId: ReturnType<typeof setInterval> | null = null;
    let lastBlackSwanCount = $state(-1);

    const macroHistorySync = useMacroHistoryPageSync({
        getGameId: () => gameId,
        getTimePeriod: () => timePeriod,
        getMacroHistoryForCharts: () => macroHistoryForCharts,
        setMacroHistoryForCharts: (v) => {
            macroHistoryForCharts = v;
        },
        getRefreshIntervalId: () => refreshIntervalId,
        setRefreshIntervalId: (id) => {
            refreshIntervalId = id;
        }
    });

    const chartMacroHistory = $derived(
        getChartMacroHistory(macroHistoryForCharts, gameState?.macroHistory ?? [])
    );
    const chartCurrentDate = $derived(
        getChartCurrentDate(macroHistoryForCharts, gameState?.currentDate)
    );

    const chartWindowEndDate = $derived(deserializeDate(gameState?.currentDate ?? chartCurrentDate));

    const historyData = $derived(
        chartMacroHistory.length > 0 && macro
            ? getHistoryForPeriod(chartMacroHistory, timePeriod, chartWindowEndDate)
            : []
    );

    const chartHistoryData = $derived.by((): AggregatedDataPoint[] => {
        if (historyData.length > 0) return historyData;
        if (!macro || !gameState) return [];
        return buildSyntheticMacroHistorySeries(macro, gameState.currentDate);
    });

    const chartLabelsWithNow = $derived(getChartLabelsWithNow(chartHistoryData, !!macro));
    const chartDatas = $derived(
        buildAllMarketChartDatas(chartHistoryData, macro, chartLabelsWithNow)
    );

    const chartVerticalMarkers = $derived(
        buildChartVerticalMarkers({
            labels: chartLabelsWithNow,
            chartHistoryData: chartHistoryData,
            chartWindowEnd: chartWindowEndDate,
            eventLog: gameState?.eventLog ?? [],
            macro
        })
    );

    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');

    function marketChartLeftYFormat(datasetCount: number) {
        if (datasetCount === 2) return formatChartCurrency;
        if (isBitcoinStandard) return formatChartBitcoin;
        return formatChartCurrency;
    }

    onMount(() => {
        if (!gameId || typeof fetch === 'undefined' || (typeof document !== 'undefined' && document.hidden))
            return;
        void macroHistorySync.refetchMacroHistory();
        macroHistorySync.setupRefreshInterval({ skipIfDocumentHidden: true });
        document.addEventListener('visibilitychange', macroHistorySync.onVisibilityChange);
    });

    let prevChartGameId: string | null = null;
    $effect(() => {
        if (gameId !== prevChartGameId) {
            prevChartGameId = gameId ?? null;
            macroHistoryForCharts = null;
        }
    });

    $effect(() => {
        timePeriod;
        if (gameId && refreshIntervalId !== null) {
            macroHistorySync.setupRefreshInterval({ skipIfDocumentHidden: true });
        }
    });

    $effect(() => {
        const log = gameState?.eventLog ?? [];
        const blackSwanCount = log.filter((e: { type?: string }) => e.type === 'black_swan').length;
        if (lastBlackSwanCount >= 0 && blackSwanCount > lastBlackSwanCount) {
            void macroHistorySync.refetchMacroHistory();
        }
        lastBlackSwanCount = blackSwanCount;
    });

    onDestroy(() => {
        if (typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', macroHistorySync.onVisibilityChange);
        }
        macroHistorySync.clearRefreshInterval();
    });
</script>

<div class="game-panel p-4 flex-1 flex flex-col min-h-0">
    {#if chartHistoryData.length > 0}
        <div class="flex items-center justify-between mb-2 flex-shrink-0">
            <h3 class="text-lg font-semibold">Market Prices - Time Series</h3>
            <div class="flex gap-2">
                <button
                    class="px-3 py-1 rounded text-sm transition-colors {timePeriod === 'month'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                    onclick={() => (timePeriod = 'month')}
                >
                    Last Month
                </button>
                <button
                    class="px-3 py-1 rounded text-sm transition-colors {timePeriod === 'year'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                    onclick={() => (timePeriod = 'year')}
                >
                    Last Year
                </button>
                <button
                    class="px-3 py-1 rounded text-sm transition-colors {timePeriod === '5years'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                    onclick={() => (timePeriod = '5years')}
                >
                    Last 5 Years
                </button>
            </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 min-h-0 overflow-auto auto-rows-fr">
            {#key chartMacroHistory?.length ?? 0}
                <div class="flex flex-col" style="min-height: {MARKET_TIME_SERIES_CHART_HEIGHT_PX}px">
                    <LineChart
                        title="Stock Index"
                        labels={chartDatas.stockIndex.labels}
                        datasets={chartDatas.stockIndex.datasets}
                        height={MARKET_TIME_SERIES_CHART_HEIGHT_PX + 'px'}
                        animate={false}
                        showLegend={chartDatas.stockIndex.datasets.length === 2}
                        yAxisFormat={marketChartLeftYFormat(chartDatas.stockIndex.datasets.length)}
                        rightAxisFormat={chartDatas.stockIndex.datasets.length === 2
                            ? formatChartBitcoin
                            : undefined}
                        verticalMarkers={chartVerticalMarkers}
                    />
                </div>

                {#if !isBitcoinStandard}
                    <div class="flex flex-col" style="min-height: {MARKET_TIME_SERIES_CHART_HEIGHT_PX}px">
                        <LineChart
                            title="Bond Index"
                            labels={chartDatas.bondIndex.labels}
                            datasets={chartDatas.bondIndex.datasets}
                            height={MARKET_TIME_SERIES_CHART_HEIGHT_PX + 'px'}
                            animate={false}
                            showLegend={chartDatas.bondIndex.datasets.length === 2}
                            yAxisFormat={marketChartLeftYFormat(chartDatas.bondIndex.datasets.length)}
                            rightAxisFormat={chartDatas.bondIndex.datasets.length === 2
                                ? formatChartBitcoin
                                : undefined}
                            verticalMarkers={chartVerticalMarkers}
                        />
                    </div>
                {/if}

                <div class="flex flex-col" style="min-height: {MARKET_TIME_SERIES_CHART_HEIGHT_PX}px">
                    <LineChart
                        title="Gold (oz)"
                        labels={chartDatas.gold.labels}
                        datasets={chartDatas.gold.datasets}
                        height={MARKET_TIME_SERIES_CHART_HEIGHT_PX + 'px'}
                        animate={false}
                        showLegend={chartDatas.gold.datasets.length === 2}
                        yAxisFormat={marketChartLeftYFormat(chartDatas.gold.datasets.length)}
                        rightAxisFormat={chartDatas.gold.datasets.length === 2
                            ? formatChartBitcoin
                            : undefined}
                        verticalMarkers={chartVerticalMarkers}
                    />
                </div>

                {#if !isBitcoinStandard}
                    <div class="flex flex-col" style="min-height: {MARKET_TIME_SERIES_CHART_HEIGHT_PX}px">
                        <LineChart
                            title="Bitcoin"
                            labels={chartDatas.bitcoin.labels}
                            datasets={chartDatas.bitcoin.datasets}
                            height={MARKET_TIME_SERIES_CHART_HEIGHT_PX + 'px'}
                            animate={false}
                            showLegend={chartDatas.bitcoin.datasets.length === 2}
                            yAxisFormat={marketChartLeftYFormat(chartDatas.bitcoin.datasets.length)}
                            rightAxisFormat={chartDatas.bitcoin.datasets.length === 2
                                ? formatChartBitcoin
                                : undefined}
                            verticalMarkers={chartVerticalMarkers}
                        />
                    </div>
                {/if}

                <div class="flex flex-col" style="min-height: {MARKET_TIME_SERIES_CHART_HEIGHT_PX}px">
                    <LineChart
                        title="Real Estate"
                        labels={chartDatas.realEstate.labels}
                        datasets={chartDatas.realEstate.datasets}
                        height={MARKET_TIME_SERIES_CHART_HEIGHT_PX + 'px'}
                        animate={false}
                        showLegend={chartDatas.realEstate.datasets.length === 2}
                        yAxisFormat={marketChartLeftYFormat(chartDatas.realEstate.datasets.length)}
                        rightAxisFormat={chartDatas.realEstate.datasets.length === 2
                            ? formatChartBitcoin
                            : undefined}
                        verticalMarkers={chartVerticalMarkers}
                    />
                </div>
            {/key}
        </div>
    {/if}

    <MarketCurrentPricesGrid
        {macro}
        {isBitcoinStandard}
        {formatCurrency}
        hasChartHistory={chartHistoryData.length > 0}
    />
</div>
