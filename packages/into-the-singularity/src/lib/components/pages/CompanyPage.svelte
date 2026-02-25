<script lang="ts">
    import { browser } from '$app/environment';
    import { onMount, onDestroy } from 'svelte';
    import { gameState, currentCompany, macroState, formatGameDate } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { INDUSTRIES, LOCATIONS } from '$lib/game/constants';
    import { page } from '$app/stores';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import type { Company, GameState, MacroState, PlayerRecord } from '$lib/game/types';
    import { fetchMacroHistory, getRefreshIntervalMs } from '$lib/composables/useMacroHistory';
    import type { CurrencyMode } from '$lib/game/utils/currencyDisplay';
    import { formatCurrency as formatCurrencyUtil, formatSharePrice as formatSharePriceUtil } from '$lib/utils/currencyFormatting';
    import MetricTooltip from '$lib/components/MetricTooltip.svelte';
    import CurrencyAmount from '$lib/components/CurrencyAmount.svelte';
    import CashAmountSlider from '$lib/components/CashAmountSlider.svelte';
    import { PieChart, LineChart } from 'shared-ui';
    import type { Dataset } from 'shared-ui';
    import { getHistoryForPeriod, type TimePeriod } from '$lib/game/macro/macroHistory';
    import { deserializeDate } from '$lib/game/utils/serializationUtils';
    import { buildSharePriceChartData } from '$lib/game/charts/sharePriceChartData';
    import { getSmoothedDailyCosts } from '$lib/game/company/formulas';
    import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
    import { getReservePercent } from '$lib/game/types';
    import { DAYS_PER_WEEK } from '$lib/game/constants/gameConstants';
    import { logger } from 'multiplayer-framework/shared';
    import CompanySelector from '$lib/components/pages/CompanySelector.svelte';
    import { formatEmployeeCount } from '$lib/game/utils/companyUtils';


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
            .then(async (res) => {
                if (!res.ok) {
                    playerLoadError = `Failed to load player info: ${res.status}`;
                    return null;
                }
                return (await res.json()) as { players?: PlayerRecord[] };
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
            .catch((err) => {
                logger.warn('Failed to update player AI map:', err);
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
        if (allCompanies.length > 0 && !hasInitialized) {
            // Prefer current player's company if available
            const playerCompanyId = currentPlayerCompany?.id;
            if (playerCompanyId) {
                selectedCompanyId = playerCompanyId;
                hasInitialized = true;
            } else {
                const firstCompanyId = allCompanies[0]?.id || null;
                if (firstCompanyId) {
                    selectedCompanyId = firstCompanyId;
                    hasInitialized = true;
                }
            }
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
            const res = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'stock_buyback', playerId, data: { amount } })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                buybackError = (data as { error?: string }).error ?? 'Buyback failed';
                return;
            }
            buybackAmount = 0;
        } catch (e) {
            logger.error('Buyback error:', e);
            buybackError = 'Request failed';
        } finally {
            isBuybackSubmitting = false;
        }
    }

    function getYearsInOperation(company: Company | null): number {
        if (!company || !macro) return 0;
        return macro.yearsElapsed;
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

    // Fixed costs (payroll, AI, infrastructure, debt) - actual cost of running the company
    const fixedCostBreakdownData = $derived.by(() => {
        if (!selectedCompany) return { labels: [] as string[], data: [] as number[], colors: [] as string[], total: 0 };

        const costs = getSmoothedDailyCosts(selectedCompany);
        const items = [
            { label: 'Payroll', value: costs.payroll, color: '#3b82f6' },
            { label: 'AI Services', value: costs.aiServices, color: '#10b981' },
            { label: 'Infrastructure', value: costs.infrastructure, color: '#f59e0b' },
            { label: 'Debt Service', value: costs.debtService, color: '#ef4444' }
        ];
        const total = costs.payroll + costs.aiServices + costs.infrastructure + costs.debtService;
        return {
            labels: items.map((i) => i.label),
            data: items.map((i) => i.value),
            colors: items.map((i) => i.color),
            total
        };
    });

    // Discretionary allocation: how the remainder (after fixed costs) is split - R&D, marketing, lobbying, engineering, manufacturing, reserve
    const discretionaryBreakdownData = $derived.by(() => {
        if (!selectedCompany) return { labels: [] as string[], data: [] as number[], colors: [] as string[], total: 0 };

        const smoothedWeekly = CorporateCalculator.calculateSmoothedWeeklyDiscretionary(selectedCompany);
        const wb = selectedCompany.weeklyBudget;
        const reservePercent = getReservePercent(wb);
        const daily = DAYS_PER_WEEK;
        const items = [
            { label: 'R&D', value: (smoothedWeekly * (wb.rdPercent / 100)) / daily, color: '#8b5cf6' },
            { label: 'Marketing', value: (smoothedWeekly * (wb.marketingPercent / 100)) / daily, color: '#ec4899' },
            { label: 'Lobbying', value: (smoothedWeekly * (wb.lobbyingPercent / 100)) / daily, color: '#06b6d4' },
            { label: 'Engineering', value: (smoothedWeekly * (wb.engineeringPercent / 100)) / daily, color: '#84cc16' },
            { label: 'Manufacturing', value: (smoothedWeekly * (wb.manufacturingPercent / 100)) / daily, color: '#eab308' },
            { label: 'Reserve', value: (smoothedWeekly * (reservePercent / 100)) / daily, color: '#64748b' }
        ];
        const total = smoothedWeekly / daily;
        return {
            labels: items.map((i) => i.label),
            data: items.map((i) => i.value),
            colors: items.map((i) => i.color),
            total
        };
    });

    // Total cost pie: two slices (Discretionary | Fixed); the two breakdown pies below break down each slice
    const totalCostPieData = $derived.by(() => {
        const discretionary = discretionaryBreakdownData.total;
        const fixed = fixedCostBreakdownData.total;
        const total = discretionary + fixed;
        return {
            labels: ['Discretionary', 'Fixed'],
            data: [discretionary, fixed],
            colors: ['#8b5cf6', '#f59e0b'],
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
        <CompanySelector
            allCompanies={allCompanies}
            selectedCompanyId={selectedCompanyId}
            playerId={playerId}
            playerIsAIMap={playerIsAIMap}
            onSelect={selectCompany}
        />
        {#if playerLoadError}
            <div class="text-sm text-amber-400 mb-2">{playerLoadError}</div>
        {/if}

        <!-- Company Overview -->
        <div class="game-panel p-6">
            <div class="flex items-center justify-between mb-4">
                <h2 class="text-2xl font-bold">Company Overview</h2>
                {#if !isEditable}
                    <span class="text-sm text-gray-400">Read Only</span>
                {/if}
            </div>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                    <div class="text-sm text-gray-400">Company Name</div>
                    <div class="text-lg font-semibold">{selectedCompany.name}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Industry</div>
                    <div class="text-lg font-semibold">{INDUSTRIES[selectedCompany.industry]?.name || selectedCompany.industry}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Location</div>
                    <div class="text-lg font-semibold">{LOCATIONS[selectedCompany.location]?.name || selectedCompany.location}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Status</div>
                    <div class="text-lg font-semibold capitalize">{selectedCompany.status}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Years in Operation</div>
                    <div class="text-lg font-semibold">{getYearsInOperation(selectedCompany)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Market Share
                        <MetricTooltip text="Your company's percentage share of the total market in your industry. Updated weekly and influenced by product quality, brand strength, revenue growth, and other performance factors. Higher market share typically leads to more revenue and competitive advantage." />
                    </div>
                    <div class="text-lg font-semibold">{selectedCompany.marketShare.toFixed(3)}%</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Product Quality
                        <MetricTooltip text="A measure of your product's quality on a scale of 0-100. Higher quality improves customer satisfaction, brand strength, and can increase revenue." />
                    </div>
                    <div class="text-lg font-semibold">{selectedCompany.productQuality.toFixed(1)}/100</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Brand Strength
                        <MetricTooltip text="The strength of your company's brand on a scale of 0-100. Strong brands command premium prices and customer loyalty, improving revenue and market position." />
                    </div>
                    <div class="text-lg font-semibold">{selectedCompany.brandStrength.toFixed(1)}/100</div>
                </div>
            </div>
        </div>

        <!-- Financial Metrics -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Financial Metrics</h2>
            <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Cash
                        <MetricTooltip text="Liquid cash available to the company. Cash is used for operations, investments, and can be held as reserves." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(selectedCompany.cash)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Credit Line
                        <MetricTooltip text="The maximum amount of credit available to your company. Typically 50% of your valuation at the start of the year. Under Bitcoin standard, credit requires Bitcoin collateral." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(selectedCompany.creditLine)} /></div>
                    <div class="text-xs text-gray-500 mt-1">
                        Available: <CurrencyAmount value={formatCurrency(selectedCompany.creditLine - selectedCompany.creditUsed)} />
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Total Debt
                        <MetricTooltip text="The total amount of money your company owes, including loans and credit used. Debt incurs interest costs that must be paid daily." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(selectedCompany.totalDebt)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Daily Revenue
                        <MetricTooltip text="The total income your company generates per day from sales and services. This is your primary source of cash flow." />
                    </div>
                    <div class="text-lg font-semibold text-green-400"><CurrencyAmount value={formatCurrency(selectedCompany.dailyRevenue)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Daily Costs
                        <MetricTooltip text="The total expenses your company incurs per day, including payroll, infrastructure, debt service, R&D, marketing, and other operational costs." />
                    </div>
                    <div class="text-lg font-semibold text-red-400"><CurrencyAmount value={formatCurrency(selectedCompany.dailyCosts.total)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Daily Profit
                        <MetricTooltip text="Daily Revenue minus Daily Costs. Positive values mean your company is profitable; negative values indicate losses." />
                    </div>
                    <div class="text-lg font-semibold">
                        <CurrencyAmount value={formatCurrency(selectedCompany.dailyRevenue - selectedCompany.dailyCosts.total)} />
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Weekly Revenue
                        <MetricTooltip text="Total revenue generated over the past week. Calculated from daily revenue or tracked separately." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(selectedCompany.weeklyRevenue || selectedCompany.dailyRevenue * 7)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Annual Revenue
                        <MetricTooltip text="Total revenue generated over the past year (trailing annual revenue). This is used in valuation calculations." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(selectedCompany.trailingAnnualRevenue || selectedCompany.dailyRevenue * 365)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Valuation
                        <MetricTooltip text="The market value of your company, calculated based on annual revenue, growth rate, profitability, tech leadership, market sentiment, and monetary standard. This represents what investors believe your company is worth." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(selectedCompany.valuation)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Net Worth
                        <MetricTooltip text="The total financial position of the company: Cash + Valuation + Portfolio Value - Total Debt. This represents the company's true financial worth including all assets and liabilities." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(selectedCompany.netWorth)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Profit Margin
                        <MetricTooltip text="The percentage of revenue that remains as profit after all costs. Calculated as (Revenue - Costs) / Revenue. Higher margins indicate more efficient operations." />
                    </div>
                    <div class="text-lg font-semibold">
                        {(selectedCompany.profitMargin * 100).toFixed(1)}%
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Human Employees
                        <MetricTooltip text="Total number of human employees working for the company. Human employees require salaries." />
                    </div>
                    <div>
                        <div class="text-lg font-semibold">{formatEmployeeCount(selectedCompany.humanEmployees)}</div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Stock Share Price Chart -->
        <div class="game-panel p-6">
            <div class="flex items-center justify-between mb-4">
                <h2 class="text-2xl font-bold">Stock Share Price</h2>
                <div class="flex items-center gap-4">
                    <div class="text-sm text-gray-400 flex items-center">
                        Current: <span class="ml-2 text-lg font-semibold text-white"><CurrencyAmount value={formatSharePrice(selectedCompany.sharePrice)} /></span>
                        <MetricTooltip text="The current market price per share of your company's stock. Calculated as Valuation divided by shares outstanding. Use Stock Buyback to reduce shares and raise the price." />
                    </div>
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
            </div>
            {#if sharePriceChartData.labels.length > 0}
                <LineChart
                    title="Share Price Over Time"
                    labels={sharePriceChartData.labels}
                    datasets={sharePriceChartData.datasets}
                    height="300px"
                    animate={false}
                    yAxisFormat={(v) => formatSharePrice(v)}
                    tension={0}
                />
            {:else}
                <div class="text-center text-gray-400 py-8">No share price data available</div>
            {/if}

            {#if isEditable && selectedCompany.status === 'active' && selectedCompany.sharePrice > 0}
                <div class="mt-6 pt-6 border-t border-gray-700">
                    <h3 class="text-lg font-semibold mb-3">Stock Buyback</h3>
                    <p class="text-sm text-gray-400 mb-3">
                        Spend cash to repurchase and retire shares. This reduces shares outstanding and raises the price per share.
                    </p>
                    <div class="flex flex-wrap items-end gap-4">
                        <div class="flex-1 min-w-[200px]">
                            <CashAmountSlider
                                id="buyback-amount"
                                label="Amount to spend"
                                cashBalance={selectedCompany.cash}
                                value={buybackAmount}
                                onValueChange={(v) => (buybackAmount = v)}
                                formatCurrency={formatCurrency}
                                maxAmountOverride={maxBuybackAmount}
                            />
                        </div>
                        {#if buybackPreview}
                            {#if buybackPreview.error}
                                <p class="text-amber-400 text-sm">{buybackPreview.error}</p>
                            {:else if buybackPreview.sharesRetired != null && buybackPreview.newPrice != null}
                                <p class="text-sm text-gray-400">
                                    Retires {buybackPreview.sharesRetired.toLocaleString()} shares. New price: <CurrencyAmount value={formatSharePrice(buybackPreview.newPrice)} />
                                </p>
                            {/if}
                        {/if}
                        <button
                            class="px-4 py-2 bg-amber-600 hover:bg-amber-700 rounded font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                            disabled={isBuybackSubmitting || buybackAmount <= 0 || !buybackPreview?.valid || !!buybackPreview?.error}
                            onclick={executeBuyback}
                        >
                            {isBuybackSubmitting ? 'Executing...' : 'Execute Buyback'}
                        </button>
                    </div>
                    {#if buybackError}
                        <p class="text-red-400 text-sm mt-2">{buybackError}</p>
                    {/if}
                    <p class="text-xs text-gray-500 mt-2">
                        Max: <CurrencyAmount value={formatCurrency(selectedCompany.cash)} />. Min shares after buyback: {MIN_SHARES_OUTSTANDING.toLocaleString()}.
                    </p>
                </div>
            {/if}
        </div>

        <!-- Cost Breakdown -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-2">Daily Cost Breakdown</h2>
            <p class="text-sm text-gray-400 mb-4 max-w-3xl">
                Total cost is split into <strong class="text-gray-300">discretionary</strong> (allocated by your budget sliders) and <strong class="text-gray-300">fixed</strong> (payroll, AI, infrastructure, debt). The first chart shows that split; the two below show how each part is spent.
            </p>

            <!-- Total daily cost: Discretionary vs Fixed (top-level) -->
            <div class="mb-6">
                <div class="text-sm text-gray-400 flex items-center mb-2">
                    Total daily cost
                    <MetricTooltip text="Total cost per day (weekly average), split into discretionary and fixed. The two charts below break down each slice." />
                </div>
                <div class="text-lg font-semibold text-white mb-2"><CurrencyAmount value={formatCurrency(totalCostPieData.total)} />/day</div>
                {#if totalCostPieData.total > 0}
                    <PieChart
                        title="Discretionary vs Fixed"
                        labels={totalCostPieData.labels}
                        data={totalCostPieData.data}
                        colors={totalCostPieData.colors}
                        height="320px"
                        valueFormat={(value) => formatCurrency(value)}
                    />
                    <p class="text-xs text-gray-500 mt-2">The two charts below break down each slice.</p>
                {:else}
                    <div class="text-center text-gray-400 py-8">No cost data</div>
                {/if}
            </div>

            <!-- Breakdown of the two slices in the total pie -->
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div>
                    <div class="text-sm text-gray-400 flex items-center mb-2">
                        Breakdown of Discretionary (left slice above)
                        <MetricTooltip text="How discretionary is allocated: R&D, Marketing, Lobbying, Engineering, Manufacturing, Reserve. Matches your budget sliders." />
                    </div>
                    <div class="text-lg font-semibold text-white mb-2"><CurrencyAmount value={formatCurrency(discretionaryBreakdownData.total)} />/day</div>
                    {#if discretionaryBreakdownData.data.length > 0 && discretionaryBreakdownData.total > 0}
                        <PieChart
                            title="Discretionary breakdown"
                            labels={discretionaryBreakdownData.labels}
                            data={discretionaryBreakdownData.data}
                            colors={discretionaryBreakdownData.colors}
                            height="320px"
                            valueFormat={(value) => formatCurrency(value)}
                        />
                    {:else}
                        <div class="text-center text-gray-400 py-8">No discretionary budget</div>
                    {/if}
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center mb-2">
                        Breakdown of Fixed (right slice above)
                        <MetricTooltip text="How fixed costs break down: Payroll (human wages), AI services, infrastructure (office/hosting), and debt service." />
                    </div>
                    <div class="text-lg font-semibold text-white mb-2"><CurrencyAmount value={formatCurrency(fixedCostBreakdownData.total)} />/day</div>
                    {#if fixedCostBreakdownData.data.length > 0}
                        <PieChart
                            title="Fixed costs breakdown"
                            labels={fixedCostBreakdownData.labels}
                            data={fixedCostBreakdownData.data}
                            colors={fixedCostBreakdownData.colors}
                            height="320px"
                            valueFormat={(value) => formatCurrency(value)}
                        />
                    {:else}
                        <div class="text-center text-gray-400 py-8">No fixed cost data</div>
                    {/if}
                </div>
            </div>
        </div>

        <!-- Performance Indicators -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Performance Indicators</h2>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Revenue Growth Rate
                        <MetricTooltip text="The annual percentage rate at which your company's revenue is growing. Positive growth indicates expansion, while negative growth suggests declining business." />
                    </div>
                    <div class="text-lg font-semibold">
                        {(selectedCompany.revenueGrowthRate * 100).toFixed(1)}%
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Product Quality</div>
                    <div class="text-lg font-semibold">{selectedCompany.productQuality.toFixed(1)}/100</div>
                    <div class="w-full bg-gray-700 rounded-full h-2 mt-2">
                        <div
                            class="bg-blue-500 h-2 rounded-full"
                            style="width: {selectedCompany.productQuality}%"
                        ></div>
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Brand Strength</div>
                    <div class="text-lg font-semibold">{selectedCompany.brandStrength.toFixed(1)}/100</div>
                    <div class="w-full bg-gray-700 rounded-full h-2 mt-2">
                        <div
                            class="bg-purple-500 h-2 rounded-full"
                            style="width: {selectedCompany.brandStrength}%"
                        ></div>
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Market Share</div>
                    <div class="text-lg font-semibold">{selectedCompany.marketShare.toFixed(3)}%</div>
                </div>
            </div>
        </div>
    </div>
{:else}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading company data...</div>
    </div>
{/if}
