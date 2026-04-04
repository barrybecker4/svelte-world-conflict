<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { currentCompany, macroState, gameState, updateGameState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { LineChart } from 'shared-ui';
    import { getHistoryForPeriod, type TimePeriod, type AggregatedDataPoint } from '$lib/game/macro/macroHistory';
    import { buildSyntheticMacroHistorySeries } from '$lib/game/macro/syntheticMacroHistoryPoint';
    import {
        buildAllMarketChartDatas,
        getChartLabelsWithNow,
        MARKET_TIME_SERIES_CHART_HEIGHT_PX
    } from '$lib/game/macro/marketsChartData';
    import { deserializeDate } from '$lib/game/utils/serializationUtils';
    import { formatCurrency as formatCurrencyUtil, formatLargeCurrency } from '$lib/utils/currencyFormatting';
    import { formatBitcoinAmount, formatChartBitcoin } from '$lib/game/utils/currencyDisplay';
    import { formatCompactNumber, formatChartCurrency } from '$lib/utils/compactNumberFormatting';
    import { MetricTooltip, CurrencyAmount } from 'shared-ui';
    import PortfolioPanel from '$lib/components/PortfolioPanel.svelte';
    import MacroRegimeReadouts from '$lib/components/MacroRegimeReadouts.svelte';
    import BuyAssetModal from '$lib/components/modals/BuyAssetModal.svelte';
    import SellAssetModal from '$lib/components/modals/SellAssetModal.svelte';
    import type { GameStateData, GameState, Industry } from '$lib/game/types';
    import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
    import { INDUSTRIES } from '$lib/game/constants';
    import {
        getChartCurrentDate,
        getChartMacroHistory,
        hydrateGameStateFromApi,
        useMacroHistoryPageSync
    } from '$lib/composables/useMacroHistory';
    import { buildChartVerticalMarkers } from '$lib/game/charts/chartVerticalMarkers';
    import { getPurchasingPowerTooltipSentence } from '$lib/game/company/purchasingPower';

    let company = $derived($currentCompany);
    let macro = $derived($macroState);
    let gameStateData = $derived($gameState);
    let mode = $derived($currencyMode);

    const tamByIndustryTooltip = $derived.by(() => {
        const base =
            "Current total addressable market size per industry. TAM grows with GDP over time and is modified by technology unlocks and events. Under fiat or transitional monetary systems, TAM also grows with inflation. Financial services TAM shrinks as bitcoin adoption increases (down to about 10% at full bitcoin standard). Company revenue is a share of their industry's TAM.";
        if (!macro) return base;
        return `${base} ${getPurchasingPowerTooltipSentence(macro)}`;
    });

    const gameId = $derived($page.params?.gameId ?? null);
    const playerId = $derived.by(() => {
        if (typeof window === 'undefined' || !gameId) return null;
        try {
            return loadGameCreator(gameId)?.playerId ?? null;
        } catch {
            return null;
        }
    });

    let showBuyModal = $state(false);
    let showSellModal = $state(false);

    // Time period selector
    let timePeriod = $state<TimePeriod>('year');

    // Macro history from API (on-demand, period-based refresh). Fallback to broadcast data.
    let macroHistoryForCharts = $state<{ macroHistory: import('$lib/game/types').MacroHistoryEntry[]; currentDate: Date | string } | null>(null);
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

    // Use real history when available; when macroHistory is empty, show live macro as one point (see syntheticMacroHistoryPoint)
    let chartHistoryData = $derived.by((): AggregatedDataPoint[] => {
        if (historyData.length > 0) return historyData;
        if (!macro || !gameStateData) return [];
        return buildSyntheticMacroHistorySeries(macro, gameStateData.currentDate);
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
            eventLog: gameStateData?.eventLog ?? [],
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
        hydrateGameStateFromApi(gameId, updateGameState);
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
        const log = gameStateData?.eventLog ?? [];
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

{#if company && macro}
    <div class="space-y-4">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 class="text-xl font-bold">Markets</h2>
            <MacroRegimeReadouts
                macro={macro}
                inflationVolatilityMultiplier={gameStateData?.config.inflationVolatilityMultiplier}
            />
        </div>

        <!-- Portfolio -->
        <div class="game-panel p-4">
            <div class="flex flex-wrap items-center justify-between gap-3 mb-2">
                <h3 class="text-lg font-semibold">Portfolio</h3>
                <div class="flex gap-2">
                    <button
                        class="px-4 py-2 rounded bg-green-700 text-white text-sm font-medium hover:bg-green-600 disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={company.status !== 'active'}
                        onclick={() => (showBuyModal = true)}
                    >
                        Buy
                    </button>
                    <button
                        class="px-4 py-2 rounded bg-amber-700 text-white text-sm font-medium hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={company.status !== 'active'}
                        onclick={() => (showSellModal = true)}
                    >
                        Sell
                    </button>
                </div>
            </div>
            <PortfolioPanel
                company={company}
                macro={macro}
                formatCurrency={formatCurrency}
                showCashOrLiquidBitcoin={true}
                companies={gameStateData?.companies}
            />
        </div>

        <!-- Time series charts + current prices (single panel so prices sit directly under charts) -->
        <div class="game-panel p-4 flex-1 flex flex-col min-h-0">
            {#if chartHistoryData.length > 0}
                <div class="flex items-center justify-between mb-2 flex-shrink-0">
                    <h3 class="text-lg font-semibold">Market Prices - Time Series</h3>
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

                <div class="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 min-h-0 overflow-auto auto-rows-fr">
                    <!-- Key forces remount when macro history grows so charts show new data (avoids stuck at 1-2 pts) -->
                    {#key chartMacroHistory?.length ?? 0}
                    <!-- Stock Index -->
                    <div class="flex flex-col" style="min-height: {MARKET_TIME_SERIES_CHART_HEIGHT_PX}px">
                        <LineChart
                            title="Stock Index"
                            labels={chartDatas.stockIndex.labels}
                            datasets={chartDatas.stockIndex.datasets}
                            height={MARKET_TIME_SERIES_CHART_HEIGHT_PX + 'px'}
                            animate={false}
                            showLegend={chartDatas.stockIndex.datasets.length === 2}
                            yAxisFormat={marketChartLeftYFormat(chartDatas.stockIndex.datasets.length)}
                            rightAxisFormat={chartDatas.stockIndex.datasets.length === 2 ? formatChartBitcoin : undefined}
                            verticalMarkers={chartVerticalMarkers}
                        />
                    </div>

                    {#if !isBitcoinStandard}
                    <!-- Bond Index: hidden under Bitcoin standard (bonds make little sense under hard money) -->
                    <div class="flex flex-col" style="min-height: {MARKET_TIME_SERIES_CHART_HEIGHT_PX}px">
                        <LineChart
                            title="Bond Index"
                            labels={chartDatas.bondIndex.labels}
                            datasets={chartDatas.bondIndex.datasets}
                            height={MARKET_TIME_SERIES_CHART_HEIGHT_PX + 'px'}
                            animate={false}
                            showLegend={chartDatas.bondIndex.datasets.length === 2}
                            yAxisFormat={marketChartLeftYFormat(chartDatas.bondIndex.datasets.length)}
                            rightAxisFormat={chartDatas.bondIndex.datasets.length === 2 ? formatChartBitcoin : undefined}
                            verticalMarkers={chartVerticalMarkers}
                        />
                    </div>
                    {/if}

                    <!-- Gold -->
                    <div class="flex flex-col" style="min-height: {MARKET_TIME_SERIES_CHART_HEIGHT_PX}px">
                        <LineChart
                            title="Gold (oz)"
                            labels={chartDatas.gold.labels}
                            datasets={chartDatas.gold.datasets}
                            height={MARKET_TIME_SERIES_CHART_HEIGHT_PX + 'px'}
                            animate={false}
                            showLegend={chartDatas.gold.datasets.length === 2}
                            yAxisFormat={marketChartLeftYFormat(chartDatas.gold.datasets.length)}
                            rightAxisFormat={chartDatas.gold.datasets.length === 2 ? formatChartBitcoin : undefined}
                            verticalMarkers={chartVerticalMarkers}
                        />
                    </div>

                    {#if !isBitcoinStandard}
                        <!-- Bitcoin price chart: under bitcoin standard 1 BTC = 1 BTC, so no chart -->
                        <div class="flex flex-col" style="min-height: {MARKET_TIME_SERIES_CHART_HEIGHT_PX}px">
                            <LineChart
                                title="Bitcoin"
                                labels={chartDatas.bitcoin.labels}
                                datasets={chartDatas.bitcoin.datasets}
                                height={MARKET_TIME_SERIES_CHART_HEIGHT_PX + 'px'}
                                animate={false}
                                showLegend={chartDatas.bitcoin.datasets.length === 2}
                                yAxisFormat={marketChartLeftYFormat(chartDatas.bitcoin.datasets.length)}
                                rightAxisFormat={chartDatas.bitcoin.datasets.length === 2 ? formatChartBitcoin : undefined}
                                verticalMarkers={chartVerticalMarkers}
                            />
                        </div>
                    {/if}

                    <!-- Real Estate -->
                    <div class="flex flex-col" style="min-height: {MARKET_TIME_SERIES_CHART_HEIGHT_PX}px">
                        <LineChart
                            title="Real Estate"
                            labels={chartDatas.realEstate.labels}
                            datasets={chartDatas.realEstate.datasets}
                            height={MARKET_TIME_SERIES_CHART_HEIGHT_PX + 'px'}
                            animate={false}
                            showLegend={chartDatas.realEstate.datasets.length === 2}
                            yAxisFormat={marketChartLeftYFormat(chartDatas.realEstate.datasets.length)}
                            rightAxisFormat={chartDatas.realEstate.datasets.length === 2 ? formatChartBitcoin : undefined}
                            verticalMarkers={chartVerticalMarkers}
                        />
                    </div>
                    {/key}
                </div>
            {/if}

            <div
                class="flex-shrink-0 {chartHistoryData.length > 0
                    ? 'mt-4 pt-4 border-t border-gray-600/50'
                    : ''}"
            >
                <h3 class="text-lg font-semibold mb-2">Current Market Prices</h3>
                <div class="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div>
                    <div class="text-xs text-gray-400 flex items-center">
                        Stock Index
                        <MetricTooltip text="Current market price of the stock index. Stocks represent ownership in companies and their prices fluctuate with market conditions and economic performance." />
                    </div>
                    <div class="text-base font-semibold"><CurrencyAmount value={formatCurrency(macro.assetPrices.stockIndex)} /></div>
                </div>
                <div>
                    <div class="text-xs text-gray-400 flex items-center">
                        <span class={isBitcoinStandard ? 'line-through' : ''}>Bond Index</span>
                        <MetricTooltip text={isBitcoinStandard
                            ? "Not tradable under Bitcoin standard: governments using hard money cannot borrow by printing; funding is via taxation only."
                            : "Current market price of the bond index. Bonds are debt securities that pay interest. Prices are inversely related to interest rates."} />
                    </div>
                    <div class="text-base font-semibold"><CurrencyAmount value={formatCurrency(macro.assetPrices.bondIndex)} /></div>
                </div>
                <div>
                    <div class="text-xs text-gray-400 flex items-center">
                        Gold (oz)
                        <MetricTooltip text="Current market price of one ounce of gold. Gold is a traditional store of value and hedge against inflation." />
                    </div>
                    <div class="text-base font-semibold"><CurrencyAmount value={formatCurrency(macro.assetPrices.gold)} /></div>
                </div>
                <div>
                    <div class="text-xs text-gray-400 flex items-center">
                        {#if isBitcoinStandard}
                            Cash
                            <MetricTooltip text="Under Bitcoin standard all values are denominated in BTC. Cash is the unit of account." />
                        {:else}
                            Bitcoin
                            <MetricTooltip text="Current market price of Bitcoin. Bitcoin is a decentralized digital currency with a fixed supply, making it a deflationary asset." />
                        {/if}
                    </div>
                    <div class="text-base font-semibold">
                        {#if isBitcoinStandard}
                            <CurrencyAmount value="₿1" />
                        {:else}
                            <CurrencyAmount value={formatCurrency(macro.assetPrices.bitcoin)} />
                        {/if}
                    </div>
                </div>
                <div>
                    <div class="text-xs text-gray-400 flex items-center">
                        Real Estate
                        <MetricTooltip text="Current market price per unit of real estate. Real estate values are influenced by economic conditions, interest rates, and population growth." />
                    </div>
                    <div class="text-base font-semibold"><CurrencyAmount value={formatCurrency(macro.assetPrices.realEstate)} /></div>
                </div>
                </div>
            </div>
        </div>

        <!-- TAM by Industry -->
        <div class="game-panel p-4">
            <h3 class="text-lg font-semibold mb-2 flex items-center gap-2">
                Total Addressable Market (TAM) by Industry
                <MetricTooltip text={tamByIndustryTooltip} />
            </h3>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
                {#each Object.entries(INDUSTRIES) as [industryKey, config]}
                    {@const industry = industryKey as Industry}
                    {@const tam = macro ? CorporateCalculator.calculateCurrentTAM(industry, macro) : 0}
                    <div>
                        <div class="text-xs text-gray-400">{config.name}</div>
                        <div class="text-base font-semibold">{formatLargeCurrency(tam, macro, mode)}</div>
                    </div>
                {/each}
            </div>
        </div>

        <BuyAssetModal
            isOpen={showBuyModal}
            {gameId}
            {playerId}
            {company}
            {macro}
            companies={gameStateData?.companies ?? new Map()}
            {formatCurrency}
            onclose={() => (showBuyModal = false)}
        />
        <SellAssetModal
            isOpen={showSellModal}
            {gameId}
            {playerId}
            {company}
            {macro}
            companies={gameStateData?.companies}
            {formatCurrency}
            onclose={() => (showSellModal = false)}
        />
    </div>
{:else}
    <div class="game-panel p-4">
        <div class="text-center text-gray-400">Loading market data...</div>
    </div>
{/if}
