<script lang="ts">
    import { browser } from '$app/environment';
    import { onMount, onDestroy } from 'svelte';
    import { gameState, currentCompany, macroState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { page } from '$app/stores';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import type { Company, GameState, MacroState, PlayerRecord } from '$lib/game/types';
    import {
        getChartCurrentDate,
        getChartMacroHistory,
        useMacroHistoryPageSync
    } from '$lib/composables/useMacroHistory';
    import type { CurrencyMode } from '$lib/game/utils/currencyDisplay';
    import { formatCurrency as formatCurrencyUtil, formatSharePrice as formatSharePriceUtil } from '$lib/utils/currencyFormatting';
    import { getHistoryForPeriod, type TimePeriod } from '$lib/game/macro/macroHistory';
    import { deserializeDate } from '$lib/game/utils/serializationUtils';
    import {
        buildSharePriceChartData,
        type SharePriceChartResult
    } from '$lib/game/charts/sharePriceChartData';
    import { buildChartVerticalMarkers } from '$lib/game/charts/chartVerticalMarkers';
    import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
    import { logger } from 'multiplayer-framework/shared';
    import CompanySelector from '$lib/components/pages/CompanySelector.svelte';
    import CompanyOverview from '$lib/components/pages/company/CompanyOverview.svelte';
    import CompanyMacroDrivers from '$lib/components/pages/company/CompanyMacroDrivers.svelte';
    import FinancialMetrics from '$lib/components/pages/company/FinancialMetrics.svelte';
    import StockPriceSection from '$lib/components/pages/company/StockPriceSection.svelte';
    import CostBreakdownSection from '$lib/components/pages/company/CostBreakdownSection.svelte';
    import PortfolioPanel from '$lib/components/PortfolioPanel.svelte';

    // Sync stores to local state for reactivity
    let gameStateSnapshot: GameState | null = $state(null);
    let company: Company | null = $state(null);
    let macro: MacroState | null = $state(null);
    let mode: CurrencyMode = $state('fiat');

    $effect(() => {
        const unsubscribeState = gameState.subscribe(v => (gameStateSnapshot = v));
        const unsubscribeCompany = currentCompany.subscribe(v => company = v);
        const unsubscribeMacro = macroState.subscribe(v => macro = v);
        const unsubscribeMode = currencyMode.subscribe(v => mode = v);

        return () => {
            unsubscribeState();
            unsubscribeCompany();
            unsubscribeMacro();
            unsubscribeMode();
        };
    });

    const gameId = $derived($page.params.gameId);

    // PlayerId from localStorage - needs to be reactive to localStorage changes
    const playerId = $derived.by(() => {
        if (typeof window === 'undefined' || !gameId) return null;
        try {
            const creatorInfo = loadGameCreator(gameId);
            return creatorInfo?.playerId || null;
        } catch {
            return null;
        }
    });

    // Map of founderId -> isAI for identifying AI players
    let playerIsAIMap = $state<Map<string, boolean>>(new Map());
    let playerLoadError = $state<string | null>(null);
    let winnerCompanyId = $state<string | undefined>(undefined);
    let gameStatus = $state<string | null>(null);

    // Update AI map and winner when game state changes (companies are available). Browser only — avoid fetch during SSR.
    $effect(() => {
        if (!browser || !gameStateSnapshot || !gameId) return;
        const snapshot = gameStateSnapshot;
        playerLoadError = null;
        fetch(`/api/game/${gameId}`)
            .then(async (response) => {
                if (!response.ok) {
                    playerLoadError = `Failed to load player info: ${response.status}`;
                    return null;
                }
                const jsonPromise = response.json();
                return (await jsonPromise) as {
                    players?: PlayerRecord[];
                    status?: string;
                    winnerCompanyId?: string;
                };
            })
            .then((data) => {
                if (data?.players && snapshot) {
                    const map = new Map<string, boolean>();
                    for (const player of data.players) {
                        for (const company of snapshot.companies.values()) {
                            if (company.founderId === player.playerId) {
                                map.set(company.founderId, player.isAI);
                            }
                        }
                    }
                    playerIsAIMap = map;
                }
                if (data?.status !== undefined) gameStatus = data.status;
                if (data?.winnerCompanyId !== undefined) winnerCompanyId = data.winnerCompanyId;
            })
            .catch((error) => {
                logger.warn('Failed to update player AI map:', error);
                playerLoadError = 'Failed to load player info.';
            });
    });

    // Get all companies and current player's company
    // Sort companies so player's company is first, then others
    const allCompanies = $derived.by(() => {
        if (!gameStateSnapshot) return [];
        const companies = Array.from(gameStateSnapshot.companies.values());
        if (!playerId) return companies;

        // Sort: player's company first, then others
        const playerCompany = companies.find(c => c.founderId === playerId);
        const otherCompanies = companies.filter(c => c.founderId !== playerId);

        return playerCompany ? [playerCompany, ...otherCompanies] : companies;
    });
    const currentPlayerCompany = $derived(allCompanies.find(c => c.founderId === playerId) || company);

    // State variable for selected company - initialize to player's company, but allow manual selection
    let selectedCompanyId = $state<string | null>(null);
    let lastPlayerId = $state<string | null>(null);
    let hasInitialized = $state(false);

    // Initialize selectedCompanyId to current player's company when companies and playerId are available
    $effect(() => {
        // Reset initialization if playerId changes
        if (playerId !== lastPlayerId) {
            lastPlayerId = playerId;
            hasInitialized = false;
            selectedCompanyId = null;
        }

        // Only auto-select on initial load, not when user manually changes selection
        if (allCompanies.length === 0 || hasInitialized) return;
        const playerCompanyId = currentPlayerCompany?.id;
        if (playerCompanyId) {
            selectedCompanyId = playerCompanyId;
            hasInitialized = true;
            return;
        }
        const firstCompanyId = allCompanies[0]?.id ?? null;
        if (firstCompanyId) {
            selectedCompanyId = firstCompanyId;
            hasInitialized = true;
        }
    });

    const selectedCompany = $derived(allCompanies.find(c => c.id === selectedCompanyId) || currentPlayerCompany);
    const isEditable = $derived(selectedCompany?.founderId === playerId);
    const companiesMap = $derived((gameStateSnapshot as GameState | null)?.companies);
    const acquirerName = $derived(
        selectedCompany?.status === 'acquired' && selectedCompany?.acquiredByCompanyId && companiesMap
            ? (companiesMap.get(selectedCompany.acquiredByCompanyId)?.name ?? null)
            : null
    );

    // Currency formatter function - uses reactive values
    const formatCurrency = $derived((amount: number | null | undefined) => formatCurrencyUtil(amount, macro, mode));
    const formatSharePrice = $derived((amount: number | null | undefined) => formatSharePriceUtil(amount, macro, mode));

    function selectCompany(companyId: string) {
        selectedCompanyId = companyId;
    }

    // Time period selector for share price chart
    let timePeriod = $state<TimePeriod>('month');

    // Macro history from API (on-demand, period-based refresh). Fallback to broadcast data.
    let macroHistoryForCharts = $state<{ macroHistory: import('$lib/game/types').MacroHistoryEntry[]; currentDate: Date | string } | null>(null);
    let refreshIntervalId: ReturnType<typeof setInterval> | null = null;

    const macroHistorySync = useMacroHistoryPageSync({
        getGameId: () => gameId ?? null,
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
        getChartMacroHistory(
            macroHistoryForCharts,
            ((gameStateSnapshot as GameState | null)?.macroHistory ?? []) as import('$lib/game/types').MacroHistoryEntry[]
        )
    );
    const chartCurrentDate = $derived(
        getChartCurrentDate(macroHistoryForCharts, (gameStateSnapshot as GameState | null)?.currentDate)
    );

    // Values below this are treated as 0 so dust does not dominate the pie
    const COST_BREAKDOWN_DUST = 1e-12;
    /** Lower = smoother pie (raw dailyCosts still update every tick). */
    const COST_PIE_SMOOTH_ALPHA = 0.1;

    const COST_PIE_LABELS = [
        'R&D',
        'Marketing',
        'Engineering',
        'Manufacturing',
        'Debt Service',
        'Taxes'
    ];
    const COST_PIE_COLORS = [
        '#8b5cf6',
        '#ec4899',
        '#84cc16',
        '#eab308',
        '#ef4444',
        '#22c55e'
    ];

    let smoothedCostData = $state<number[]>([]);
    let smoothedCostTotal = $state(0);
    const prevBlendedRef = { data: [] as number[], total: 0, companyId: null as string | null };

    const rawCostBreakdown = $derived.by(() => {
        if (!selectedCompany || !macro) return null;
        const costs = selectedCompany.dailyCosts;
        const wb = selectedCompany.weeklyBudget;
        if (!costs || !wb) return null;
        const preTaxFixed = costs.payroll + costs.aiServices + costs.infrastructure + costs.debtService;
        const taxes = costs.taxes ?? 0;
        const discretionaryDaily = costs.total - preTaxFixed - taxes;
        const fixedPeopleAndPlatform = costs.payroll + costs.aiServices + costs.infrastructure;
        /** Discretionary + fixed people/platform, split like the weekly sliders (relative weights if they sum under 100). */
        const allocBase = discretionaryDaily + fixedPeopleAndPlatform;
        const wp =
            wb.rdPercent + wb.marketingPercent + wb.engineeringPercent + wb.manufacturingPercent;
        const rawData =
            wp > COST_BREAKDOWN_DUST
                ? [
                      (allocBase * wb.rdPercent) / wp,
                      (allocBase * wb.marketingPercent) / wp,
                      (allocBase * wb.engineeringPercent) / wp,
                      (allocBase * wb.manufacturingPercent) / wp,
                      costs.debtService,
                      taxes
                  ]
                : [
                      allocBase / 4,
                      allocBase / 4,
                      allocBase / 4,
                      allocBase / 4,
                      costs.debtService,
                      taxes
                  ];
        const data = rawData.map((v) => (Math.abs(v) < COST_BREAKDOWN_DUST ? 0 : v));
        return { data, total: data.reduce((s, v) => s + v, 0), companyId: selectedCompany.id };
    });

    $effect(() => {
        const raw = rawCostBreakdown;
        if (!raw) return;
        const companyChanged = prevBlendedRef.companyId !== raw.companyId;
        prevBlendedRef.companyId = raw.companyId;
        const alpha =
            companyChanged || prevBlendedRef.data.length !== raw.data.length ? 1 : COST_PIE_SMOOTH_ALPHA;
        const blendedData = raw.data.map((v, i) => alpha * v + (1 - alpha) * (prevBlendedRef.data[i] ?? v));
        const blendedTotal = alpha * raw.total + (1 - alpha) * prevBlendedRef.total;
        prevBlendedRef.data = blendedData;
        prevBlendedRef.total = blendedTotal;
        smoothedCostData = blendedData;
        smoothedCostTotal = blendedTotal;
    });

    const costBreakdownPieData = $derived.by(() => {
        const rows = COST_PIE_LABELS.map((label, i) => ({
            label,
            value: smoothedCostData[i] ?? 0,
            color: COST_PIE_COLORS[i],
            i
        }));
        rows.sort((a, b) => b.value - a.value || a.i - b.i);
        return {
            labels: rows.map((r) => r.label),
            data: rows.map((r) => r.value),
            colors: rows.map((r) => r.color),
            total: smoothedCostTotal
        };
    });

    // Window end = live game date so chart slides as time advances (not stale API currentDate)
    const chartWindowEndDate = $derived(
        deserializeDate((gameStateSnapshot as GameState | null)?.currentDate ?? chartCurrentDate)
    );

    // Get aggregated history data for selected time period
    const historyData = $derived.by(() => {
        if (!chartMacroHistory.length || !macro) return [];
        return getHistoryForPeriod(chartMacroHistory, timePeriod, chartWindowEndDate);
    });

    const gdpGrowthRecentForDrivers = $derived.by(() =>
        historyData.slice(-10).map((d) => d.indicators.gdpGrowthRate)
    );

    const sharePriceChartData = $derived.by((): SharePriceChartResult => {
        if (!selectedCompany || !macro) {
            return { labels: [], datasets: [] };
        }
        return buildSharePriceChartData({
            historyData,
            selectedCompany,
            btcPerDollarAtTransition: macro.monetaryStandard === 'bitcoin' ? macro.btcPerDollarAtTransition : undefined,
            bitcoinStandardTransitionDate:
                macro.monetaryStandard === 'bitcoin' ? macro.bitcoinStandardTransitionDate : undefined
        });
    });

    const sharePriceVerticalMarkers = $derived(
        buildChartVerticalMarkers({
            labels: sharePriceChartData.labels,
            chartHistoryData: historyData,
            chartWindowEnd: chartWindowEndDate,
            eventLog: (gameStateSnapshot as GameState | null)?.eventLog ?? [],
            macro
        })
    );

    onMount(() => {
        if (!gameId) return;
        void macroHistorySync.refetchMacroHistory();
        macroHistorySync.setupRefreshInterval();
    });

    $effect(() => {
        timePeriod;
        if (gameId && refreshIntervalId !== null) macroHistorySync.setupRefreshInterval();
    });

    onDestroy(() => {
        macroHistorySync.clearRefreshInterval();
    });
</script>

{#if selectedCompany && macro}
    <div class="space-y-2">
        <div class="sticky -top-2 z-10 -mx-4 px-4 pt-0 pb-1.5 bg-gray-900">
            <CompanySelector
                allCompanies={allCompanies}
                selectedCompanyId={selectedCompanyId}
                playerId={playerId}
                playerIsAIMap={playerIsAIMap}
                winnerCompanyId={gameStatus === 'COMPLETED' ? winnerCompanyId : undefined}
                onSelect={selectCompany}
            />
        </div>
        {#if playerLoadError}
            <div class="text-sm text-amber-400 mb-2">{playerLoadError}</div>
        {/if}

        <CompanyOverview
            selectedCompany={selectedCompany}
            isEditable={isEditable}
            acquirerName={acquirerName}
            allCompanies={allCompanies}
            viewerFounderId={playerId}
        />
        <FinancialMetrics
            selectedCompany={selectedCompany}
            macro={macro}
            formatCurrency={formatCurrency}
            allCompanies={allCompanies}
            viewerFounderId={playerId}
        />
        <StockPriceSection
            selectedCompany={selectedCompany}
            timePeriod={timePeriod}
            onTimePeriodChange={(period) => (timePeriod = period)}
            sharePriceChartData={sharePriceChartData}
            verticalMarkers={sharePriceVerticalMarkers}
            formatSharePrice={formatSharePrice}
            formatCurrency={formatCurrency}
            isEditable={isEditable}
            showBuyback={false}
            macro={macro}
            currentDate={chartWindowEndDate}
            allCompanies={allCompanies}
            viewerFounderId={playerId}
        />
        <CostBreakdownSection
            costBreakdownPieData={costBreakdownPieData}
            formatCurrency={formatCurrency}
            macro={macro}
            allCompanies={allCompanies}
            viewerFounderId={playerId}
        />
        <div class="game-panel p-4">
            <h2 class="text-xl font-bold mb-2">Portfolio</h2>
            <PortfolioPanel
                company={selectedCompany}
                macro={macro}
                formatCurrency={formatCurrency}
                showCashOrLiquidBitcoin={true}
                isOwnCompany={isEditable}
                companies={gameStateSnapshot?.companies}
                allCompanies={allCompanies}
                viewerFounderId={playerId}
            />
        </div>
        <CompanyMacroDrivers
            company={selectedCompany}
            macro={macro}
            gdpGrowthRecent={gdpGrowthRecentForDrivers}
        />
    </div>
{/if}
{#if !selectedCompany || !macro}
    <div class="game-panel p-4">
        <div class="text-center text-gray-400">Loading company data...</div>
    </div>
{/if}
