<script lang="ts">
    import { browser } from '$app/environment';
    import { onMount, onDestroy } from 'svelte';
    import { gameState, currentCompany, macroState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { page } from '$app/stores';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import type { Company, GameState, MacroState, PlayerRecord } from '$lib/game/types';
    import { fetchMacroHistory, getRefreshIntervalMs } from '$lib/composables/useMacroHistory';
    import type { CurrencyMode } from '$lib/game/utils/currencyDisplay';
    import { formatCurrency as formatCurrencyUtil, formatSharePrice as formatSharePriceUtil } from '$lib/utils/currencyFormatting';
    import type { Dataset } from 'shared-ui';
    import { getHistoryForPeriod, type TimePeriod } from '$lib/game/macro/macroHistory';
    import { deserializeDate } from '$lib/game/utils/serializationUtils';
    import { buildSharePriceChartData } from '$lib/game/charts/sharePriceChartData';
    import { getSmoothedDailyCosts } from '$lib/game/company/formulas';
    import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
    import { DAYS_PER_WEEK } from '$lib/game/constants/gameConstants';
    import { logger } from 'multiplayer-framework/shared';
    import CompanySelector from '$lib/components/pages/CompanySelector.svelte';
    import CompanyOverview from '$lib/components/pages/company/CompanyOverview.svelte';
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

    // Update AI map when game state changes (companies are available). Browser only — avoid fetch during SSR.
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
                return (await jsonPromise) as { players?: PlayerRecord[] };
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

    // Currency formatter function - uses reactive values
    const formatCurrency = $derived((amount: number | null | undefined) => formatCurrencyUtil(amount, macro, mode));
    const formatSharePrice = $derived((amount: number | null | undefined) => formatSharePriceUtil(amount, macro, mode));

    const MIN_SHARES_OUTSTANDING = 100_000;
    let buybackAmount = $state<number>(0);
    let buybackError = $state<string | null>(null);
    let isBuybackSubmitting = $state(false);

    const maxBuybackAmount = $derived.by(() => {
        if (!selectedCompany || selectedCompany.sharePrice <= 0) return undefined;
        const maxSharesRetirable = Math.max(0, selectedCompany.sharesOutstanding - MIN_SHARES_OUTSTANDING);
        const maxByShares = maxSharesRetirable * selectedCompany.sharePrice;
        return Math.min(selectedCompany.cash * 0.9, maxByShares, selectedCompany.cash);
    });

    $effect(() => {
        const max = maxBuybackAmount;
        if (max != null && buybackAmount > max) {
            buybackAmount = max;
        }
    });

    const buybackPreview = $derived.by(() => {
        if (!selectedCompany || !isEditable || selectedCompany.status !== 'active') return null;
        const amount = buybackAmount;
        if (amount <= 0) return null;
        if (selectedCompany.sharePrice <= 0) return null;
        const sharesRetired = Math.floor(amount / selectedCompany.sharePrice);
        if (sharesRetired <= 0) return null;
        const newShares = selectedCompany.sharesOutstanding - sharesRetired;
        if (newShares < MIN_SHARES_OUTSTANDING) return { error: `Would reduce shares below minimum (${MIN_SHARES_OUTSTANDING.toLocaleString()})` };
        const newPrice = selectedCompany.valuation / newShares;
        return { sharesRetired, newPrice, valid: amount <= selectedCompany.cash };
    });

    async function executeBuyback() {
        if (!gameId || !playerId || !selectedCompany || !isEditable) return;
        const amount = buybackAmount;
        if (amount <= 0) {
            buybackError = 'Select an amount to spend';
            return;
        }
        if (amount > selectedCompany.cash) {
            buybackError = 'Insufficient cash';
            return;
        }
        buybackError = null;
        isBuybackSubmitting = true;
        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'stock_buyback', playerId, data: { amount } })
            });
            const jsonPromise = response.json();
            const data = await jsonPromise.catch(() => ({}));
            if (!response.ok) {
                buybackError = (data as { error?: string }).error ?? 'Buyback failed';
                return;
            }
            buybackAmount = 0;
        } catch (error) {
            logger.error('Buyback error:', error);
            buybackError = 'Request failed';
        } finally {
            isBuybackSubmitting = false;
        }
    }

    function selectCompany(companyId: string) {
        selectedCompanyId = companyId;
    }

    // Time period selector for share price chart
    let timePeriod = $state<TimePeriod>('month');

    // Macro history from API (on-demand, period-based refresh). Fallback to broadcast data.
    let macroHistoryForCharts = $state<{ macroHistory: import('$lib/game/types').MacroHistoryEntry[]; currentDate: Date | string } | null>(null);
    let refreshIntervalId: ReturnType<typeof setInterval> | null = null;

    const chartMacroHistory = $derived(
        (macroHistoryForCharts?.macroHistory ?? (gameStateSnapshot as GameState | null)?.macroHistory ?? []) as import('$lib/game/types').MacroHistoryEntry[]
    );
    const chartCurrentDate = $derived(
        macroHistoryForCharts?.currentDate ?? (gameStateSnapshot as GameState | null)?.currentDate ?? new Date()
    );

    // Single cost breakdown: R&D, Marketing, Lobbying, Engineering, Manufacturing, Debt Service (matches allocation sliders)
    const costBreakdownPieData = $derived.by(() => {
        if (!selectedCompany) return { labels: [] as string[], data: [] as number[], colors: [] as string[], total: 0 };

        const smoothedWeekly = CorporateCalculator.calculateSmoothedWeeklyDiscretionary(selectedCompany);
        const costs = getSmoothedDailyCosts(selectedCompany);
        const wb = selectedCompany.weeklyBudget;
        const daily = DAYS_PER_WEEK;
        const items = [
            { label: 'R&D', value: (smoothedWeekly * (wb.rdPercent / 100)) / daily, color: '#8b5cf6' },
            { label: 'Marketing', value: (smoothedWeekly * (wb.marketingPercent / 100)) / daily, color: '#ec4899' },
            { label: 'Lobbying', value: (smoothedWeekly * (wb.lobbyingPercent / 100)) / daily, color: '#06b6d4' },
            { label: 'Engineering', value: (smoothedWeekly * (wb.engineeringPercent / 100)) / daily, color: '#84cc16' },
            { label: 'Manufacturing', value: (smoothedWeekly * (wb.manufacturingPercent / 100)) / daily, color: '#eab308' },
            { label: 'Debt Service', value: costs.debtService, color: '#ef4444' }
        ];
        const total = items.reduce((sum, i) => sum + i.value, 0);
        return {
            labels: items.map((i) => i.label),
            data: items.map((i) => i.value),
            colors: items.map((i) => i.color),
            total
        };
    });

    // Get aggregated history data for selected time period
    const historyData = $derived.by(() => {
        if (!chartMacroHistory.length || !macro) return [];
        return getHistoryForPeriod(chartMacroHistory, timePeriod, deserializeDate(chartCurrentDate));
    });

    const sharePriceChartData = $derived.by((): { labels: string[]; datasets: Dataset[] } => {
        if (!selectedCompany || !macro) {
            return { labels: [], datasets: [] };
        }
        return buildSharePriceChartData({
            historyData,
            selectedCompany
        }) as { labels: string[]; datasets: Dataset[] };
        });

    async function refetchMacroHistory() {
        if (!gameId) return;
        const result = await fetchMacroHistory(gameId);
        if (result) macroHistoryForCharts = result;
    }

    function setupRefreshInterval() {
        if (refreshIntervalId) clearInterval(refreshIntervalId);
        if (!gameId || typeof setInterval === 'undefined') return;
        const ms = getRefreshIntervalMs(timePeriod);
        refreshIntervalId = setInterval(refetchMacroHistory, ms);
    }

    onMount(() => {
        if (!gameId) return;
        refetchMacroHistory();
        setupRefreshInterval();
    });

    $effect(() => {
        timePeriod;
        if (gameId && refreshIntervalId !== null) setupRefreshInterval();
    });

    onDestroy(() => {
        if (refreshIntervalId) clearInterval(refreshIntervalId);
    });
</script>

{#if selectedCompany && macro}
    <div class="space-y-6">
        <div class="sticky -top-6 z-10 -mx-6 px-6 pt-0 pb-2 bg-gray-900">
            <CompanySelector
                allCompanies={allCompanies}
                selectedCompanyId={selectedCompanyId}
                playerId={playerId}
                playerIsAIMap={playerIsAIMap}
                onSelect={selectCompany}
            />
        </div>
        {#if playerLoadError}
            <div class="text-sm text-amber-400 mb-2">{playerLoadError}</div>
        {/if}

        <CompanyOverview selectedCompany={selectedCompany} isEditable={isEditable} />
        <FinancialMetrics selectedCompany={selectedCompany} formatCurrency={formatCurrency} />
        <StockPriceSection
            selectedCompany={selectedCompany}
            timePeriod={timePeriod}
            onTimePeriodChange={(period) => (timePeriod = period)}
            sharePriceChartData={sharePriceChartData}
            formatSharePrice={formatSharePrice}
            formatCurrency={formatCurrency}
            isEditable={isEditable}
            buybackAmount={buybackAmount}
            onBuybackAmountChange={(v) => (buybackAmount = v)}
            maxBuybackAmount={maxBuybackAmount}
            buybackPreview={buybackPreview}
            buybackError={buybackError}
            isBuybackSubmitting={isBuybackSubmitting}
            onExecuteBuyback={executeBuyback}
        />
        <CostBreakdownSection costBreakdownPieData={costBreakdownPieData} formatCurrency={formatCurrency} />
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Portfolio</h2>
            <PortfolioPanel
                company={selectedCompany}
                macro={macro}
                formatCurrency={formatCurrency}
                showCashOrLiquidBitcoin={isEditable}
                isOwnCompany={isEditable}
            />
        </div>
    </div>
{/if}
{#if !selectedCompany || !macro}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading company data...</div>
    </div>
{/if}
