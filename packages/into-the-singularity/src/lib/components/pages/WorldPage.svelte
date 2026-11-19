<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { macroState, formatGameDate, gameState, currentCompany, updateGameState } from '#lib/stores/gameState.js';
    import { currencyMode } from '#lib/stores/currencyDisplay.js';
    import { LineChart } from 'shared-ui';
    import type { Dataset } from 'shared-ui';
    import { getHistoryForPeriod, type TimePeriod, type AggregatedDataPoint } from '#lib/game/macro/macroHistory.js';
    import { buildSyntheticMacroHistorySeries } from '#lib/game/macro/syntheticMacroHistoryPoint.js';
    import { buildWorldCharts } from '#lib/game/macro/worldCharts.js';
    import {
        formatCurrency as formatCurrencyUtil,
        formatLargeCurrency,
        formatEnergyThroughputTwPerDay
    } from '#lib/utils/currencyFormatting.js';
    import CompactNumber from '#lib/components/CompactNumber.svelte';
    import { formatCompactCurrency, formatCompactNumber } from '#lib/utils/compactNumberFormatting.js';
    import { calculateAIWorkforcePercentage, getEffectiveLifeExpectancy } from '#lib/game/macro/macroIndicators.js';
    import { deserializeDate } from '#lib/game/utils/serializationUtils.js';
    import { CurrencyAmount, MetricTooltip } from 'shared-ui';
    import { CurrencyDisplay } from '#lib/game/utils/currencyDisplay.js';
    import { getMacroTooltip } from '#lib/game/utils/macroTooltipCopy.js';
    import { MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX } from '#lib/game/constants/gameConstants.js';
    import { formatNetWorthMomentumPercent } from '#lib/game/utils/formatNetWorthMomentumPercent.js';
    import {
        getChartCurrentDate,
        getChartMacroHistory,
        hydrateGameStateFromApi,
        useMacroHistoryPageSync
    } from '#lib/composables/useMacroHistory.js';
    import { buildChartVerticalMarkers } from '#lib/game/charts/chartVerticalMarkers.js';
    import RiskDeckPanel from '#lib/components/RiskDeckPanel.svelte';
    import MacroRegimeReadouts from '#lib/components/MacroRegimeReadouts.svelte';
    import { DEFAULT_BLACK_SWAN_RISK_DECK_LIMIT, getBlackSwanRiskDeck } from '#lib/game/events/blackSwanRiskDeck.js';
    import { getNearestRivalSummary } from '#lib/client/industryCompetition.js';
    import { computeWorldPageYoY } from '#lib/game/macro/worldMetricYoY.js';
    import WorldMetricYoY from '#lib/components/pages/WorldMetricYoY.svelte';

    function formatInnovationPaceLabel(rdFocus: string | null | undefined): string {
        if (!rdFocus) return 'Balanced';
        return rdFocus
            .replaceAll('_', ' ')
            .split(' ')
            .filter(Boolean)
            .map(part => part.charAt(0).toUpperCase() + part.slice(1))
            .join(' ');
    }

    let macro = $derived($macroState);
    let gameStateData = $derived($gameState);
    let company = $derived($currentCompany);
    let mode = $derived($currencyMode);

    const gameId = $derived($page.params?.gameId ?? null);

    // Time period selector
    let timePeriod = $state<TimePeriod>('year');

    // Macro history from API (on-demand, period-based refresh). Fallback to broadcast data.
    let macroHistoryForCharts = $state<{
        macroHistory: import('#lib/game/types.js').MacroHistoryEntry[];
        currentDate: Date | string;
    } | null>(null);
    let refreshIntervalId: ReturnType<typeof setInterval> | null = null;
    let lastBlackSwanCount = $state(-1);

    const macroHistorySync = useMacroHistoryPageSync({
        getGameId: () => gameId,
        getTimePeriod: () => timePeriod,
        getMacroHistoryForCharts: () => macroHistoryForCharts,
        setMacroHistoryForCharts: v => {
            macroHistoryForCharts = v;
        },
        getRefreshIntervalId: () => refreshIntervalId,
        setRefreshIntervalId: id => {
            refreshIntervalId = id;
        }
    });

    const chartMacroHistory = $derived(getChartMacroHistory(macroHistoryForCharts, gameStateData?.macroHistory ?? []));
    const chartCurrentDate = $derived(getChartCurrentDate(macroHistoryForCharts, gameStateData?.currentDate));

    // Reactive currency formatter - updates when mode changes
    let formatCurrency = $derived((amount: number | null | undefined) => formatCurrencyUtil(amount, macro, mode));

    // Window end = live game date so chart slides as time advances (not stale API currentDate)
    const chartWindowEndDate = $derived(deserializeDate(gameStateData?.currentDate ?? chartCurrentDate));

    const worldYoY = $derived.by(() => {
        if (!macro) return null;
        return computeWorldPageYoY(macro, chartMacroHistory, chartWindowEndDate, mode);
    });

    // Get aggregated history data for selected time period
    let historyData = $derived(
        chartMacroHistory.length > 0 && macro
            ? getHistoryForPeriod(chartMacroHistory, timePeriod, chartWindowEndDate)
            : []
    );

    let chartHistoryData = $derived.by((): AggregatedDataPoint[] => {
        if (historyData.length > 0) return historyData;
        if (!macro || !gameStateData) return [];
        return buildSyntheticMacroHistorySeries(macro, gameStateData.currentDate);
    });

    const ECONOMIC_INDICATOR_CHART_HEIGHT = '150px';

    const worldCharts = $derived.by(() => buildWorldCharts({ historyData: chartHistoryData, macro }));

    const worldGdpRawForTooltip = $derived.by(() => {
        if (!macro) return null as number | null;
        return macro.monetaryStandard === 'bitcoin' && macro.globalGdpBtc != null
            ? macro.globalGdpBtc
            : (macro.globalGdp ?? 100_000_000_000_000);
    });

    const worldGdpStoredAsBtc = $derived(!!(macro?.monetaryStandard === 'bitcoin' && macro?.globalGdpBtc != null));

    function economyValueTooltipScale(amountNative: number, amountIsBtc: boolean, displayMode: typeof mode): number {
        if (amountIsBtc) return amountNative;
        if (!macro) return amountNative;
        if (macro.monetaryStandard === 'bitcoin') {
            const p = new CurrencyDisplay('bitcoin').getBtcPrice(macro);
            return p > 0 ? amountNative / p : 0;
        }
        if (displayMode === 'bitcoin') {
            const p = new CurrencyDisplay('bitcoin').getBtcPrice(macro);
            return p > 0 ? amountNative / p : 0;
        }
        return amountNative;
    }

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
    let hasDigitalHumans = $derived((macro?.digitalHumanPopulation ?? 0) > 0);
    const industryRival = $derived.by(() =>
        gameStateData && company ? getNearestRivalSummary(gameStateData, company) : null
    );

    const riskDeck = $derived(
        gameStateData ? getBlackSwanRiskDeck(gameStateData, { limit: DEFAULT_BLACK_SWAN_RISK_DECK_LIMIT }) : null
    );

    onMount(() => {
        if (!gameId || typeof fetch === 'undefined' || (typeof document !== 'undefined' && document.hidden)) return;
        hydrateGameStateFromApi(gameId, updateGameState);
        void macroHistorySync.refetchMacroHistory();
        macroHistorySync.setupRefreshInterval({ skipIfDocumentHidden: true });
        document.addEventListener('visibilitychange', macroHistorySync.onVisibilityChange);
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

{#if macro && gameStateData}
    <div class="flex flex-col">
        <div class="mb-4 max-w-4xl flex-shrink-0">
            <h2 class="mb-4 text-xl font-bold">World Economy</h2>
            <div class="game-panel mb-4 p-4">
                <h3 class="mb-2 text-lg font-semibold">Company Momentum</h3>
                <div class="grid grid-cols-1 gap-3 md:grid-cols-4">
                    <div class="rounded border border-blue-500/30 bg-blue-500/10 p-2">
                        <div class="flex items-center gap-1 text-xs text-blue-200">
                            Net worth trend
                            <MetricTooltip
                                text="Percent change in your net worth versus valuation at start of year. Positive values indicate momentum."
                            />
                        </div>
                        <div class="text-base font-semibold">
                            {company
                                ? formatNetWorthMomentumPercent(company.netWorth, company.valuationAtStartOfYear)
                                : 'n/a'}
                        </div>
                    </div>
                    <div class="rounded border border-indigo-500/30 bg-indigo-500/10 p-2">
                        <div class="flex items-center gap-1 text-xs text-indigo-200">
                            Innovation pace
                            <MetricTooltip
                                text="Your current R&D focus area. This signals where your technology investments are concentrated."
                            />
                        </div>
                        <div class="text-base font-semibold">
                            {formatInnovationPaceLabel(company?.techState?.rdFocus)}
                        </div>
                    </div>
                    <div class="rounded border border-rose-500/30 bg-rose-500/10 p-2">
                        <div class="flex items-center gap-1 text-xs text-rose-200">
                            Risk exposure
                            <MetricTooltip
                                text="Debt as a percentage of net worth. Higher values imply less resilience to market shocks."
                            />
                        </div>
                        <div class="text-base font-semibold">
                            {company && company.netWorth > 0
                                ? `${(((company.totalDebt ?? 0) / company.netWorth) * 100).toFixed(0)}% debt/net worth`
                                : 'n/a'}
                        </div>
                    </div>
                    <div class="rounded border border-amber-500/30 bg-amber-500/10 p-2">
                        <div class="flex items-center gap-1 text-xs text-amber-200">
                            Industry race
                            <MetricTooltip
                                text="Net-worth gap to your nearest same-industry rival. Positive sign means you are ahead; negative means you are behind."
                            />
                        </div>
                        <div class="text-sm font-semibold">
                            {#if industryRival}
                                {industryRival.rival.name}:
                                {industryRival.netWorthGap >= 0 ? '-' : '+'}
                                <CurrencyAmount
                                    value={formatCompactCurrency(Math.abs(industryRival.netWorthGap))}
                                    scaleAmount={Math.abs(industryRival.netWorthGap)}
                                    scaleTooltipMode="compact"
                                />
                            {:else}
                                No close rival yet
                            {/if}
                        </div>
                    </div>
                </div>
            </div>

            <!-- Global Statistics -->
            <div class="game-panel mb-4 p-4">
                <h3 class="mb-2 text-lg font-semibold">Global Statistics</h3>
                <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            {hasDigitalHumans ? 'Biological Human Population' : 'Global Population'}
                            <MetricTooltip
                                text={hasDigitalHumans
                                    ? getMacroTooltip('biologicalHumanPopulation', macro.monetaryStandard)
                                    : getMacroTooltip('globalPopulation', macro.monetaryStandard)}
                            />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="text-base font-semibold">
                                <CompactNumber value={macro.biologicalHumanPopulation ?? macro.globalPopulation} />
                            </div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.biologicalHumanPopulation} />{/if}
                        </div>
                    </div>
                    {#if hasDigitalHumans}
                        <div>
                            <div class="flex items-center text-xs text-gray-400">
                                Digital Human Population
                                <MetricTooltip
                                    text={getMacroTooltip('digitalHumanPopulation', macro.monetaryStandard)}
                                />
                            </div>
                            <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                                <div class="text-base font-semibold">
                                    <CompactNumber value={macro.digitalHumanPopulation ?? 0} />
                                </div>
                                {#if worldYoY}<WorldMetricYoY yoy={worldYoY.digitalHumanPopulation} />{/if}
                            </div>
                        </div>
                    {/if}
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Life Expectancy
                            <MetricTooltip text={getMacroTooltip('lifeExpectancy', macro.monetaryStandard)} />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="text-base font-semibold">
                                {getEffectiveLifeExpectancy(macro).toFixed(0)} years
                            </div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.lifeExpectancy} />{/if}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Global AI Population
                            <MetricTooltip text={getMacroTooltip('globalAIPopulation', macro.monetaryStandard)} />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="text-base font-semibold">
                                <CompactNumber value={macro.globalAIPopulation.total} />
                            </div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.globalAIPopulation} />{/if}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Years Elapsed
                            <MetricTooltip text={getMacroTooltip('yearsElapsed', macro.monetaryStandard)} />
                        </div>
                        <div class="text-base font-semibold">{macro.yearsElapsed}</div>
                    </div>
                </div>
            </div>

            <RiskDeckPanel deck={riskDeck} />

            <!-- Macro Indicators -->
            <div class="game-panel p-4">
                <h3 class="mb-2 text-lg font-semibold">Economic Indicators</h3>
                <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Global GDP
                            <MetricTooltip text={getMacroTooltip('globalGdp', macro.monetaryStandard)} />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="text-base font-semibold">
                                {#if worldGdpRawForTooltip != null}
                                    <CurrencyAmount
                                        value={formatLargeCurrency(
                                            macro.monetaryStandard === 'bitcoin' && macro.globalGdpBtc != null
                                                ? macro.globalGdpBtc
                                                : (macro.globalGdp ?? 100_000_000_000_000),
                                            macro,
                                            mode
                                        )}
                                        scaleAmount={economyValueTooltipScale(
                                            worldGdpRawForTooltip,
                                            worldGdpStoredAsBtc,
                                            mode
                                        )}
                                        scaleTooltipMode="compact"
                                    />
                                {/if}
                            </div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.globalGdp} />{/if}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            {macro.monetaryStandard === 'bitcoin' ? 'Real output growth' : 'GDP Growth Rate'}
                            <MetricTooltip text={getMacroTooltip('gdpGrowthRate', macro.monetaryStandard)} />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="text-base font-semibold">
                                {macro.gdpGrowthRate >= 1
                                    ? (macro.gdpGrowthRate * 100).toFixed(0)
                                    : (macro.gdpGrowthRate * 100).toFixed(1)}%
                            </div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.gdpGrowthRate} />{/if}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Inflation
                            <MetricTooltip text={getMacroTooltip('inflation', macro.monetaryStandard)} />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="text-base font-semibold">
                                {macro.monetaryStandard === 'bitcoin'
                                    ? `-${(macro.btcDeflationRate * 100).toFixed(1)}%`
                                    : `+${(macro.inflationRate * 100).toFixed(1)}%`}
                            </div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.inflation} />{/if}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Unemployment
                            <MetricTooltip text={getMacroTooltip('unemployment', macro.monetaryStandard)} />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="text-base font-semibold">
                                {Math.min(100, Math.max(0, macro.unemploymentRate * 100)).toFixed(1)}%
                            </div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.unemployment} />{/if}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Interest Rate
                            <MetricTooltip text={getMacroTooltip('interestRate', macro.monetaryStandard)} />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="text-base font-semibold">{(macro.interestRate * 100).toFixed(1)}%</div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.interestRate} />{/if}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Debt/GDP
                            <MetricTooltip text={getMacroTooltip('debtToGdp', macro.monetaryStandard)} />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="text-base font-semibold">{(macro.debtToGdp * 100).toFixed(0)}%</div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.debtToGdp} />{/if}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Energy Throughput
                            <MetricTooltip text={getMacroTooltip('energyThroughput', macro.monetaryStandard)} />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="text-base font-semibold">
                                <CompactNumber value={macro.energyThroughputTwPerDay ?? 18} /> TW/day
                            </div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.energyThroughput} />{/if}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Median Home {mode === 'bitcoin' || macro.monetaryStandard === 'bitcoin' ? '(₿)' : ''}
                            <MetricTooltip text={getMacroTooltip('medianHomePrice', macro.monetaryStandard)} />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="text-base font-semibold">
                                {macro.monetaryStandard === 'bitcoin' && macro.medianHomePriceBtc != null
                                    ? formatCurrencyUtil(macro.medianHomePriceBtc, macro, mode)
                                    : macro.assetPrices?.realEstate != null
                                      ? formatCurrencyUtil(
                                            (macro.assetPrices.realEstate ?? 0) * MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX,
                                            macro,
                                            mode
                                        )
                                      : '—'}
                            </div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.medianHome} />{/if}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Market Sentiment
                            <MetricTooltip text={getMacroTooltip('marketSentiment', macro.monetaryStandard)} />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="text-base font-semibold">{(macro.marketSentiment * 100).toFixed(0)}/100</div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.marketSentiment} />{/if}
                        </div>
                    </div>
                    {#if macro.monetaryStandard !== 'bitcoin'}
                        <div>
                            <div class="flex items-center text-xs text-gray-400">
                                Bitcoin Adoption
                                <MetricTooltip text={getMacroTooltip('bitcoinAdoption', macro.monetaryStandard)} />
                            </div>
                            <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                                <div class="text-base font-semibold">{macro.bitcoinAdoption.toFixed(1)}%</div>
                                {#if worldYoY}<WorldMetricYoY yoy={worldYoY.bitcoinAdoption} />{/if}
                            </div>
                        </div>
                        <div>
                            <div class="flex items-center text-xs text-gray-400">
                                Fiat Confidence
                                <MetricTooltip text={getMacroTooltip('fiatConfidence', macro.monetaryStandard)} />
                            </div>
                            <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                                <div class="text-base font-semibold">{macro.fiatConfidence.toFixed(1)}/100</div>
                                {#if worldYoY}<WorldMetricYoY yoy={worldYoY.fiatConfidence} />{/if}
                            </div>
                        </div>
                    {/if}
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Monetary Standard
                            <MetricTooltip text={getMacroTooltip('monetaryStandard', macro.monetaryStandard)} />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="flex items-center gap-2 text-base font-semibold capitalize">
                                {macro.monetaryStandard === 'bitcoin'
                                    ? '₿'
                                    : macro.monetaryStandard === 'transitional'
                                      ? '⚡'
                                      : '$'}
                                {macro.monetaryStandard}
                            </div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.monetaryStandard} />{/if}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            AI Workforce %
                            <MetricTooltip text={getMacroTooltip('aiWorkforcePct', macro.monetaryStandard)} />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="text-base font-semibold">{(currentAIWorkforcePct * 100).toFixed(1)}%</div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.aiWorkforcePct} />{/if}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Political Stability
                            <MetricTooltip text={getMacroTooltip('politicalStability', macro.monetaryStandard)} />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="text-base font-semibold">
                                {Math.round(
                                    macro.politicalStability <= 1
                                        ? macro.politicalStability * 100
                                        : macro.politicalStability
                                )}/100
                            </div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.politicalStability} />{/if}
                        </div>
                    </div>
                    <div>
                        <div class="flex items-center text-xs text-gray-400">
                            Fear Index
                            <MetricTooltip text={getMacroTooltip('fearIndex', macro.monetaryStandard)} />
                        </div>
                        <div class="flex min-w-0 flex-row flex-wrap items-baseline gap-1.5">
                            <div class="text-base font-semibold">{Math.round(macro.fearIndex)}/100</div>
                            {#if worldYoY}<WorldMetricYoY yoy={worldYoY.fearIndex} />{/if}
                        </div>
                    </div>
                </div>
                <div class="mt-3 border-t border-gray-700/80 pt-3">
                    <MacroRegimeReadouts
                        {macro}
                        inflationVolatilityMultiplier={gameStateData.config.inflationVolatilityMultiplier}
                    />
                </div>
            </div>
        </div>

        <!-- Time Series Charts -->
        {#if chartHistoryData.length > 0}
            <div class="game-panel flex flex-col p-4">
                <div class="mb-2 flex flex-shrink-0 items-center justify-between">
                    <h3 class="text-lg font-semibold">Economic Indicators - Time Series</h3>
                    <div class="flex gap-2">
                        <button
                            class="rounded px-3 py-1 text-sm transition-colors {timePeriod === 'month'
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                            onclick={() => (timePeriod = 'month')}
                        >
                            Last Month
                        </button>
                        <button
                            class="rounded px-3 py-1 text-sm transition-colors {timePeriod === 'year'
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                            onclick={() => (timePeriod = 'year')}
                        >
                            Last Year
                        </button>
                        <button
                            class="rounded px-3 py-1 text-sm transition-colors {timePeriod === '5years'
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                            onclick={() => (timePeriod = '5years')}
                        >
                            Last 5 Years
                        </button>
                    </div>
                </div>

                <!-- Key forces remount when macro history grows so charts show new data (avoids stuck at 1-2 pts) -->
                {#key chartMacroHistory?.length ?? 0}
                    <div class="grid auto-rows-min grid-cols-1 content-start gap-3 md:grid-cols-2">
                        <!-- GDP Growth / Real output growth -->
                        <div class="flex flex-col">
                            <LineChart
                                title={macro.monetaryStandard === 'bitcoin'
                                    ? 'Real output growth (%)'
                                    : 'GDP Growth Rate (%)'}
                                titleTooltipText={getMacroTooltip('gdpGrowthRate', macro.monetaryStandard)}
                                labels={worldCharts.gdpChartData.labels}
                                datasets={worldCharts.gdpChartData.datasets}
                                height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                                animate={false}
                                showLegend={false}
                                yAxisFormat={v => `${v.toFixed(1)}%`}
                                verticalMarkers={chartVerticalMarkers}
                            />
                        </div>

                        <!-- Global GDP -->
                        <div class="flex flex-col">
                            <LineChart
                                title={worldCharts.globalGdpChartData.datasets.length === 2
                                    ? 'Global GDP'
                                    : macro.monetaryStandard === 'bitcoin'
                                      ? 'Global GDP (₿)'
                                      : 'Global GDP'}
                                titleTooltipText={getMacroTooltip('globalGdp', macro.monetaryStandard)}
                                labels={worldCharts.globalGdpChartData.labels}
                                datasets={worldCharts.globalGdpChartData.datasets}
                                height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                                animate={false}
                                showLegend={worldCharts.globalGdpChartData.datasets.length === 2}
                                yAxisFormat={worldCharts.globalGdpChartData.datasets.length === 2
                                    ? v => formatCompactCurrency(v * 1e12)
                                    : macro.monetaryStandard === 'bitcoin'
                                      ? v => '₿' + formatCompactNumber(v)
                                      : v => formatCompactCurrency(v * 1e12)}
                                rightAxisFormat={worldCharts.globalGdpChartData.datasets.length === 2
                                    ? v => '₿' + formatCompactNumber(v)
                                    : undefined}
                                verticalMarkers={chartVerticalMarkers}
                            />
                        </div>

                        <!-- Inflation Rate -->
                        <div class="flex flex-col">
                            <LineChart
                                title="Inflation Rate (%)"
                                titleTooltipText={getMacroTooltip('inflation', macro.monetaryStandard)}
                                labels={worldCharts.inflationChartData.labels}
                                datasets={worldCharts.inflationChartData.datasets}
                                height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                                animate={false}
                                showLegend={false}
                                yAxisFormat={v => `${v.toFixed(1)}%`}
                                verticalMarkers={chartVerticalMarkers}
                            />
                        </div>

                        <!-- Unemployment Rate -->
                        <div class="flex flex-col">
                            <LineChart
                                title="Unemployment Rate (%)"
                                titleTooltipText={getMacroTooltip('unemployment', macro.monetaryStandard)}
                                labels={worldCharts.unemploymentChartData.labels}
                                datasets={worldCharts.unemploymentChartData.datasets}
                                height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                                animate={false}
                                showLegend={false}
                                yAxisFormat={v => `${v.toFixed(0)}%`}
                                verticalMarkers={chartVerticalMarkers}
                            />
                        </div>

                        <!-- Interest Rate -->
                        <div class="flex flex-col">
                            <LineChart
                                title="Interest Rate (%)"
                                titleTooltipText={getMacroTooltip('interestRate', macro.monetaryStandard)}
                                labels={worldCharts.interestChartData.labels}
                                datasets={worldCharts.interestChartData.datasets}
                                height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                                animate={false}
                                showLegend={false}
                                yAxisFormat={v => `${v.toFixed(1)}%`}
                                verticalMarkers={chartVerticalMarkers}
                            />
                        </div>

                        <!-- Market Sentiment -->
                        <div class="flex flex-col">
                            <LineChart
                                title="Market Sentiment (0-100)"
                                titleTooltipText={getMacroTooltip('marketSentiment', macro.monetaryStandard)}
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
                                    titleTooltipText={getMacroTooltip('bitcoinAdoption', macro.monetaryStandard)}
                                    labels={worldCharts.bitcoinChartData.labels}
                                    datasets={worldCharts.bitcoinChartData.datasets}
                                    height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                                    animate={false}
                                    showLegend={false}
                                    yAxisFormat={v => `${v.toFixed(1)}%`}
                                    verticalMarkers={chartVerticalMarkers}
                                />
                            </div>

                            <!-- Fiat Confidence -->
                            <div class="flex flex-col">
                                <LineChart
                                    title="Fiat Confidence (0-100)"
                                    titleTooltipText={getMacroTooltip('fiatConfidence', macro.monetaryStandard)}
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
                                titleTooltipText={getMacroTooltip('aiWorkforcePct', macro.monetaryStandard)}
                                labels={worldCharts.aiWorkforceChartData.labels}
                                datasets={worldCharts.aiWorkforceChartData.datasets}
                                height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                                animate={false}
                                showLegend={false}
                                yAxisFormat={v => `${v.toFixed(1)}%`}
                                verticalMarkers={chartVerticalMarkers}
                            />
                        </div>

                        <!-- AI productivity gain (macro model units x100) -->
                        <div class="flex flex-col">
                            <LineChart
                                title="AI productivity gain (×100)"
                                titleTooltipText={getMacroTooltip('aiProductivityGain', macro.monetaryStandard)}
                                labels={worldCharts.aiProductivityChartData.labels}
                                datasets={worldCharts.aiProductivityChartData.datasets}
                                height={ECONOMIC_INDICATOR_CHART_HEIGHT}
                                animate={false}
                                showLegend={false}
                                yAxisFormat={v => v.toFixed(1)}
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
