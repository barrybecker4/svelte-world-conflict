<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { currentCompany, macroState, gameState, updateGameState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { LineChart } from 'shared-ui';
    import type { Dataset } from 'shared-ui';
    import { getHistoryForPeriod, type TimePeriod, type AggregatedDataPoint } from '$lib/game/macro/macroHistory';
    import { deserializeDate } from '$lib/game/utils/serializationUtils';
    import { formatCurrency as formatCurrencyUtil, formatLargeCurrency } from '$lib/utils/currencyFormatting';
    import { formatBitcoinAmount, CurrencyDisplay } from '$lib/game/utils/currencyDisplay';
    import { formatCompactNumber } from '$lib/utils/compactNumberFormatting';
    import MetricTooltip from '$lib/components/MetricTooltip.svelte';
    import CurrencyAmount from '$lib/components/CurrencyAmount.svelte';
    import BuyAssetModal from '$lib/components/modals/BuyAssetModal.svelte';
    import SellAssetModal from '$lib/components/modals/SellAssetModal.svelte';
    import type { GameStateData, GameState, Industry } from '$lib/game/types';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { INDUSTRIES } from '$lib/game/constants';
    import { fetchMacroHistory, getRefreshIntervalMs } from '$lib/composables/useMacroHistory';

    let company = $derived($currentCompany);
    let macro = $derived($macroState);
    let gameStateData = $derived($gameState);
    let mode = $derived($currencyMode);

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
    let timePeriod = $state<TimePeriod>('month');

    // Macro history from API (on-demand, period-based refresh). Fallback to broadcast data.
    let macroHistoryForCharts = $state<{ macroHistory: import('$lib/game/types').MacroHistoryEntry[]; currentDate: Date | string } | null>(null);
    let refreshIntervalId: ReturnType<typeof setInterval> | null = null;

    const chartMacroHistory = $derived(
        macroHistoryForCharts?.macroHistory ?? gameStateData?.macroHistory ?? []
    );
    const chartCurrentDate = $derived(
        macroHistoryForCharts?.currentDate ?? gameStateData?.currentDate ?? new Date()
    );

    // Reactive currency formatter - updates when mode changes
    let formatCurrency = $derived((amount: number | null | undefined) => formatCurrencyUtil(amount, macro, mode));

    // Get aggregated history data for selected time period
    let historyData = $derived(
        chartMacroHistory.length > 0 && macro
            ? getHistoryForPeriod(chartMacroHistory, timePeriod, deserializeDate(chartCurrentDate))
            : []
    );

    // Use real history when available; when macroHistory is empty at game start, show current
    // prices as a single point so charts appear immediately (avoid needing a page refresh)
    let chartHistoryData = $derived.by((): AggregatedDataPoint[] => {
        if (historyData.length > 0) return historyData;
        if (!macro || !gameStateData) return [];
        const date = deserializeDate(gameStateData.currentDate);
        const ap = macro.assetPrices;
        return [
            {
                date,
                indicators: {
                    gdpGrowthRate: 0,
                    globalGdp: macro.globalGdp ?? 0,
                    inflationRate: 0,
                    unemploymentRate: 0,
                    interestRate: 0,
                    marketSentiment: 0,
                    bitcoinAdoption: 0,
                    fiatConfidence: 0,
                    btcDeflationRate: 0,
                    aiWorkforcePercentage: 0,
                    assetPrices: {
                        stockIndex: ap?.stockIndex ?? 0,
                        bondIndex: ap?.bondIndex ?? 0,
                        gold: ap?.gold ?? 0,
                        bitcoin: ap?.bitcoin ?? 0,
                        realEstate: ap?.realEstate ?? 0
                    },
                    companySharePrices: {}
                },
                label: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
            }
        ];
    });

    const MARKET_TIME_SERIES_CHART_HEIGHT_PX = 160; // 30% less than previous 200px

    // Chart colors
    const CHART_COLORS = {
        stockIndex: '#3b82f6', // blue
        bondIndex: '#10b981', // green
        gold: '#f59e0b', // amber
        bitcoin: '#f97316', // orange
        realEstate: '#8b5cf6', // purple
    };

    function getChartLabelsWithNow(
        historyData: AggregatedDataPoint[],
        hasMacro: boolean
    ): string[] {
        const labels = historyData.map((d) => d.label);
        if (!hasMacro) return labels;
        const withNow = [...labels, 'Now'];
        return withNow;
    }

    const chartLabelsWithNow = $derived(getChartLabelsWithNow(chartHistoryData, !!macro));

    type AssetPriceKey = 'stockIndex' | 'bondIndex' | 'gold' | 'bitcoin' | 'realEstate';

    function historyPricesForAsset(
        history: AggregatedDataPoint[],
        assetKey: AssetPriceKey,
        currentPrice: number
    ): number[] {
        const prices = history.map((d) => {
            const ap = d.indicators.assetPrices;
            const price = ap ? ap[assetKey] : undefined;
            return price != null && price > 0 ? price : currentPrice;
        });
        return prices;
    }

    function appendCurrentPrice(prices: number[], current: number | undefined, hasMacro: boolean): number[] {
        if (!hasMacro || current == null) return prices;
        return [...prices, current];
    }

    // Prepare chart data for each asset; append "Now" with current price so chart reflects live price after trades
    let stockChartData = $derived({
        labels: chartLabelsWithNow,
        datasets: [{
            label: 'Stock Index',
            data: (() => {
                const current = macro?.assetPrices?.stockIndex ?? 0;
                const prices = historyPricesForAsset(chartHistoryData, 'stockIndex', current);
                return appendCurrentPrice(prices, macro?.assetPrices?.stockIndex, !!macro);
            })(),
            color: CHART_COLORS.stockIndex
        }] as Dataset[]
    });

    let bondChartData = $derived({
        labels: chartLabelsWithNow,
        datasets: [{
            label: 'Bond Index',
            data: (() => {
                const current = macro?.assetPrices?.bondIndex ?? 0;
                const prices = historyPricesForAsset(chartHistoryData, 'bondIndex', current);
                return appendCurrentPrice(prices, macro?.assetPrices?.bondIndex, !!macro);
            })(),
            color: CHART_COLORS.bondIndex
        }] as Dataset[]
    });

    let goldChartData = $derived({
        labels: chartLabelsWithNow,
        datasets: [{
            label: 'Gold (oz)',
            data: (() => {
                const current = macro?.assetPrices?.gold ?? 0;
                const prices = historyPricesForAsset(chartHistoryData, 'gold', current);
                return appendCurrentPrice(prices, macro?.assetPrices?.gold, !!macro);
            })(),
            color: CHART_COLORS.gold
        }] as Dataset[]
    });

    let bitcoinChartData = $derived({
        labels: chartLabelsWithNow,
        datasets: [{
            label: 'Bitcoin',
            data: (() => {
                const current = macro?.assetPrices?.bitcoin ?? 0;
                const prices = historyPricesForAsset(chartHistoryData, 'bitcoin', current);
                return appendCurrentPrice(prices, macro?.assetPrices?.bitcoin, !!macro);
            })(),
            color: CHART_COLORS.bitcoin
        }] as Dataset[]
    });

    let realEstateChartData = $derived({
        labels: chartLabelsWithNow,
        datasets: [{
            label: 'Real Estate',
            data: (() => {
                const current = macro?.assetPrices?.realEstate ?? 0;
                const prices = historyPricesForAsset(chartHistoryData, 'realEstate', current);
                return appendCurrentPrice(prices, macro?.assetPrices?.realEstate, !!macro);
            })(),
            color: CHART_COLORS.realEstate
        }] as Dataset[]
    });

    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const btcPrice = $derived(macro ? new CurrencyDisplay('bitcoin').getBtcPrice(macro) : 0);
    const liquidBitcoin = $derived(
        isBitcoinStandard && macro && company
            ? company.cash / (btcPrice || 1) + (company.portfolio?.bitcoin ?? 0)
            : 0
    );

    async function refetchMacroHistory() {
        if (!gameId) return;
        const result = await fetchMacroHistory(gameId);
        if (result) macroHistoryForCharts = result;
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
                const d = data as { gameState?: GameStateData | GameState } | null;
                if (d?.gameState) updateGameState(d.gameState);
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

    onDestroy(() => {
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange);
        if (refreshIntervalId) clearInterval(refreshIntervalId);
    });
</script>

{#if company && macro}
    <div class="space-y-6">
        <h2 class="text-2xl font-bold">Markets</h2>

        <!-- Portfolio -->
        <div class="game-panel p-6">
            <div class="flex flex-wrap items-center justify-between gap-4 mb-4">
                <h3 class="text-xl font-semibold">Portfolio</h3>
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
            <div class="grid grid-cols-2 md:grid-cols-6 gap-4">
                {#if isBitcoinStandard}
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            Bitcoin
                            <MetricTooltip text="Liquid bitcoin: cash reserves plus bitcoin holdings. Under bitcoin standard there is no separate fiat." />
                        </div>
                        <div class="text-lg font-semibold"><CurrencyAmount value={formatBitcoinAmount(liquidBitcoin)} /></div>
                        <div class="text-xs text-gray-500">—</div>
                    </div>
                {:else}
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            Cash
                            <MetricTooltip text="Cash reserves available for operations and asset purchases." />
                        </div>
                        <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(company.cash)} /></div>
                        <div class="text-xs text-gray-500">—</div>
                    </div>
                {/if}
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Stock Index
                        <MetricTooltip text="Number of stock index shares owned by your company. The value below shows the total market value of these holdings." />
                    </div>
                    <div class="text-lg font-semibold">{formatCompactNumber(company.portfolio.stock_index)} shares</div>
                    <div class="text-xs text-gray-500"><CurrencyAmount value={formatCurrency(company.portfolio.stock_index * macro.assetPrices.stockIndex)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Bond Index
                        <MetricTooltip text="Number of bond index shares owned by your company. The value below shows the total market value of these holdings." />
                    </div>
                    <div class="text-lg font-semibold">{formatCompactNumber(company.portfolio.bond_index)} shares</div>
                    <div class="text-xs text-gray-500"><CurrencyAmount value={formatCurrency(company.portfolio.bond_index * macro.assetPrices.bondIndex)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Gold
                        <MetricTooltip text="Amount of gold (in ounces) owned by your company. The value below shows the total market value of these holdings." />
                    </div>
                    <div class="text-lg font-semibold">{formatCompactNumber(company.portfolio.gold)} oz</div>
                    <div class="text-xs text-gray-500"><CurrencyAmount value={formatCurrency(company.portfolio.gold * macro.assetPrices.gold)} /></div>
                </div>
                {#if !isBitcoinStandard}
                    <div>
                        <div class="text-sm text-gray-400 flex items-center">
                            Bitcoin
                            <MetricTooltip text="Amount of Bitcoin owned by your company. The value below shows the total market value of these holdings." />
                        </div>
                        <div class="text-lg font-semibold"><CurrencyAmount value={formatBitcoinAmount(company.portfolio.bitcoin)} /></div>
                        <div class="text-xs text-gray-500"><CurrencyAmount value={formatCurrency(company.portfolio.bitcoin * macro.assetPrices.bitcoin)} /></div>
                    </div>
                {/if}
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Real Estate
                        <MetricTooltip text="Number of real estate units owned by your company. The value below shows the total market value of these holdings." />
                    </div>
                    <div class="text-lg font-semibold">{formatCompactNumber(company.portfolio.real_estate)} units</div>
                    <div class="text-xs text-gray-500"><CurrencyAmount value={formatCurrency(company.portfolio.real_estate * macro.assetPrices.realEstate)} /></div>
                </div>
            </div>
        </div>

        <!-- Market Prices -->
        <div class="game-panel p-6">
            <h3 class="text-xl font-semibold mb-4">Current Market Prices</h3>
            <div class="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Stock Index
                        <MetricTooltip text="Current market price of the stock index. Stocks represent ownership in companies and their prices fluctuate with market conditions and economic performance." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(macro.assetPrices.stockIndex)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        <span class={isBitcoinStandard ? 'line-through' : ''}>Bond Index</span>
                        <MetricTooltip text={isBitcoinStandard
                            ? "Not tradable under Bitcoin standard: governments using hard money cannot borrow by printing; funding is via taxation only."
                            : "Current market price of the bond index. Bonds are debt securities that pay interest. Prices are inversely related to interest rates."} />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(macro.assetPrices.bondIndex)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Gold (oz)
                        <MetricTooltip text="Current market price of one ounce of gold. Gold is a traditional store of value and hedge against inflation." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(macro.assetPrices.gold)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Bitcoin
                        <MetricTooltip text={isBitcoinStandard
                            ? "Under bitcoin standard the unit of account is fixed: 1 BTC = 1 BTC."
                            : "Current market price of Bitcoin. Bitcoin is a decentralized digital currency with a fixed supply, making it a deflationary asset."} />
                    </div>
                    <div class="text-lg font-semibold">
                        {#if isBitcoinStandard}
                            <CurrencyAmount value="₿1" />
                        {:else}
                            <CurrencyAmount value={formatCurrency(macro.assetPrices.bitcoin)} />
                        {/if}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Real Estate
                        <MetricTooltip text="Current market price per unit of real estate. Real estate values are influenced by economic conditions, interest rates, and population growth." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(macro.assetPrices.realEstate)} /></div>
                </div>
            </div>
        </div>

        <!-- Time Series Charts -->
        {#if chartHistoryData.length > 0}
            <div class="game-panel p-6 flex-1 flex flex-col min-h-0">
                <div class="flex items-center justify-between mb-4 flex-shrink-0">
                    <h3 class="text-xl font-semibold">Market Prices - Time Series</h3>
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

                <div class="grid grid-cols-1 md:grid-cols-2 gap-6 flex-1 min-h-0 overflow-auto auto-rows-fr">
                    <!-- Key forces remount when macro history grows so charts show new data (avoids stuck at 1-2 pts) -->
                    {#key chartMacroHistory?.length ?? 0}
                    <!-- Stock Index -->
                    <div class="flex flex-col" style="min-height: {MARKET_TIME_SERIES_CHART_HEIGHT_PX}px">
                        <LineChart
                            title="Stock Index"
                            labels={stockChartData.labels}
                            datasets={stockChartData.datasets}
                            height={MARKET_TIME_SERIES_CHART_HEIGHT_PX + 'px'}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => formatCurrency(v)}
                        />
                    </div>

                    <!-- Bond Index -->
                    <div class="flex flex-col" style="min-height: {MARKET_TIME_SERIES_CHART_HEIGHT_PX}px">
                        <LineChart
                            title="Bond Index"
                            labels={bondChartData.labels}
                            datasets={bondChartData.datasets}
                            height={MARKET_TIME_SERIES_CHART_HEIGHT_PX + 'px'}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => formatCurrency(v)}
                        />
                    </div>

                    <!-- Gold -->
                    <div class="flex flex-col" style="min-height: {MARKET_TIME_SERIES_CHART_HEIGHT_PX}px">
                        <LineChart
                            title="Gold (oz)"
                            labels={goldChartData.labels}
                            datasets={goldChartData.datasets}
                            height={MARKET_TIME_SERIES_CHART_HEIGHT_PX + 'px'}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => formatCurrency(v)}
                        />
                    </div>

                    {#if !isBitcoinStandard}
                        <!-- Bitcoin price chart: under bitcoin standard 1 BTC = 1 BTC, so no chart -->
                        <div class="flex flex-col" style="min-height: {MARKET_TIME_SERIES_CHART_HEIGHT_PX}px">
                            <LineChart
                                title="Bitcoin"
                                labels={bitcoinChartData.labels}
                                datasets={bitcoinChartData.datasets}
                                height={MARKET_TIME_SERIES_CHART_HEIGHT_PX + 'px'}
                                animate={false}
                                showLegend={false}
                                yAxisFormat={(v) => formatCurrency(v)}
                            />
                        </div>
                    {/if}

                    <!-- Real Estate -->
                    <div class="flex flex-col" style="min-height: {MARKET_TIME_SERIES_CHART_HEIGHT_PX}px">
                        <LineChart
                            title="Real Estate"
                            labels={realEstateChartData.labels}
                            datasets={realEstateChartData.datasets}
                            height={MARKET_TIME_SERIES_CHART_HEIGHT_PX + 'px'}
                            animate={false}
                            showLegend={false}
                            yAxisFormat={(v) => formatCurrency(v)}
                        />
                    </div>
                    {/key}
                </div>
            </div>
        {/if}

        <!-- TAM by Industry -->
        <div class="game-panel p-6">
            <h3 class="text-xl font-semibold mb-4 flex items-center gap-2">
                Total Addressable Market (TAM) by Industry
                <MetricTooltip text="Current total addressable market size per industry. TAM grows with GDP over time and is modified by technology unlocks and events. Under fiat or transitional monetary systems, TAM also grows with inflation. Financial services TAM shrinks as bitcoin adoption increases (down to about 10% at full bitcoin standard). Company revenue is a share of their industry's TAM." />
            </h3>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                {#each Object.entries(INDUSTRIES) as [industryKey, config]}
                    {@const industry = industryKey as Industry}
                    {@const tam = macro ? CorporateCalculator.calculateCurrentTAM(industry, macro) : 0}
                    <div>
                        <div class="text-sm text-gray-400">{config.name}</div>
                        <div class="text-lg font-semibold">{formatLargeCurrency(tam, macro, mode)}</div>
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
            {formatCurrency}
            onclose={() => (showSellModal = false)}
        />
    </div>
{:else}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading market data...</div>
    </div>
{/if}
