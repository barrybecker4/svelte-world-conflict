<script lang="ts">
    import { gameState, currentCompany, macroState, formatGameDate } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { INDUSTRIES, LOCATIONS } from '$lib/game/constants';
    import { page } from '$app/stores';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import type { Company, GameState, MacroState, PlayerRecord } from '$lib/game/types';
    import type { CurrencyMode } from '$lib/game/currencyDisplay';
    import { formatCurrency as formatCurrencyUtil } from '$lib/utils/currencyFormatting';
    import MetricTooltip from '$lib/components/MetricTooltip.svelte';

    // Sync stores to local state for reactivity
    let state: GameState | null = $state(null);
    let company: Company | null = $state(null);
    let macro: MacroState | null = $state(null);
    let mode: CurrencyMode = $state('fiat');

    $effect(() => {
        const unsubscribeState = gameState.subscribe(v => state = v);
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

    // Update AI map when state changes (companies are available)
    $effect(() => {
        if (state && gameId && typeof window !== 'undefined') {
            // Fetch player data to match with companies
            fetch(`/api/game/${gameId}`)
                .then(res => res.ok ? res.json() : null)
                .then((data: { players?: PlayerRecord[] } | null) => {
                    if (data?.players && state) {
                        const map = new Map<string, boolean>();
                        for (const player of data.players) {
                            // Match players to companies by founderId (playerId == founderId)
                            for (const company of state.companies.values()) {
                                if (company.founderId === player.playerId) {
                                    map.set(company.founderId, player.isAI);
                                }
                            }
                        }
                        playerIsAIMap = map;
                    }
                })
                .catch(err => console.warn('Failed to update player AI map:', err));
        }
    });

    // Get all companies and current player's company
    // Sort companies so player's company is first, then others
    const allCompanies = $derived.by(() => {
        if (!state) return [];
        const companies = Array.from(state.companies.values());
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
                console.log('[CompanyPage] Initializing with player company:', {
                    playerId,
                    playerCompanyId,
                    companyName: currentPlayerCompany?.name
                });
                selectedCompanyId = playerCompanyId;
                hasInitialized = true;
            } else {
                // Fallback to first company if player's company not found
                const firstCompanyId = allCompanies[0]?.id || null;
                if (firstCompanyId) {
                    console.log('[CompanyPage] Player company not found, using first company:', {
                        playerId,
                        firstCompanyId
                    });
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

    function getYearsInOperation(company: Company | null): number {
        if (!company || !macro) return 0;
        return macro.yearsElapsed;
    }

    function selectCompany(companyId: string) {
        selectedCompanyId = companyId;
    }
</script>

{#if selectedCompany && macro}
    <div class="space-y-6">
        <!-- Company Selector -->
        {#if allCompanies.length > 1}
            <div class="game-panel p-4">
                <div class="mb-2 text-sm text-gray-400">Select Company to View:</div>
                <div class="flex flex-wrap gap-2 border-b border-gray-700 pb-2">
                    {#each allCompanies as comp}
                        <button
                            onclick={() => selectCompany(comp.id)}
                            class="px-4 py-2 text-sm font-medium border-b-2 transition-colors {selectedCompanyId === comp.id
                                ? 'border-blue-500 text-blue-400'
                                : 'border-transparent text-gray-400 hover:text-gray-300'}"
                        >
                            {#if playerIsAIMap.get(comp.founderId)}
                                <span class="mr-2">🤖</span>
                            {:else}
                                <span class="mr-2">👤</span>
                            {/if}
                            {comp.name}
                            {#if comp.founderId === playerId}
                                <span class="ml-2 text-xs text-gray-500">(You)</span>
                            {/if}
                        </button>
                    {/each}
                </div>
            </div>
        {:else if allCompanies.length === 1}
            <div class="game-panel p-4">
                <div class="text-sm text-gray-400">
                    Showing:
                    {#if playerIsAIMap.get(allCompanies[0].founderId)}
                        <span class="mr-1">🤖</span>
                    {:else}
                        <span class="mr-1">👤</span>
                    {/if}
                    <span class="text-white font-medium">{allCompanies[0].name}</span>
                </div>
            </div>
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
                        <MetricTooltip text="Your company's percentage share of the total market in your industry. Higher market share typically leads to more revenue and competitive advantage." />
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

        <!-- Workforce -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Workforce</h2>
            <div class="grid grid-cols-2 gap-4">
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Human Employees
                        <MetricTooltip text="Total number of human employees working for the company. Human employees require salaries and have morale levels that affect productivity." />
                    </div>
                    <div class="text-lg font-semibold">{selectedCompany.humanEmployees}</div>
                    <div class="text-xs text-gray-500 mt-1">
                        Morale: {selectedCompany.humanWorkforce.morale.toFixed(1)}/100
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        AI Employees
                        <MetricTooltip text="Total number of AI employees across all tiers (Assistants, Workers, Managers, Executives). AI employees have fixed monthly costs and become available at different years." />
                    </div>
                    <div class="text-lg font-semibold">
                        {selectedCompany.aiEmployees.assistants +
                         selectedCompany.aiEmployees.workers +
                         selectedCompany.aiEmployees.managers +
                         selectedCompany.aiEmployees.executives}
                    </div>
                    <div class="text-xs text-gray-500 mt-1">
                        Assistants: {selectedCompany.aiEmployees.assistants} |
                        Workers: {selectedCompany.aiEmployees.workers} |
                        Managers: {selectedCompany.aiEmployees.managers} |
                        Executives: {selectedCompany.aiEmployees.executives}
                    </div>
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
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.cash)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Credit Line
                        <MetricTooltip text="The maximum amount of credit available to your company. Typically 50% of your valuation at the start of the year. Under Bitcoin standard, credit requires Bitcoin collateral." />
                    </div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.creditLine)}</div>
                    <div class="text-xs text-gray-500 mt-1">
                        Available: {formatCurrency(selectedCompany.creditLine - selectedCompany.creditUsed)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Total Debt
                        <MetricTooltip text="The total amount of money your company owes, including loans and credit used. Debt incurs interest costs that must be paid daily." />
                    </div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.totalDebt)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Daily Revenue
                        <MetricTooltip text="The total income your company generates per day from sales and services. This is your primary source of cash flow." />
                    </div>
                    <div class="text-lg font-semibold text-green-400">{formatCurrency(selectedCompany.dailyRevenue)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Daily Costs
                        <MetricTooltip text="The total expenses your company incurs per day, including payroll, infrastructure, debt service, R&D, marketing, and other operational costs." />
                    </div>
                    <div class="text-lg font-semibold text-red-400">{formatCurrency(selectedCompany.dailyCosts.total)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Daily Profit
                        <MetricTooltip text="Daily Revenue minus Daily Costs. Positive values mean your company is profitable; negative values indicate losses." />
                    </div>
                    <div class="text-lg font-semibold">
                        {formatCurrency(selectedCompany.dailyRevenue - selectedCompany.dailyCosts.total)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Weekly Revenue
                        <MetricTooltip text="Total revenue generated over the past week. Calculated from daily revenue or tracked separately." />
                    </div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.weeklyRevenue || selectedCompany.dailyRevenue * 7)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Annual Revenue
                        <MetricTooltip text="Total revenue generated over the past year (trailing annual revenue). This is used in valuation calculations." />
                    </div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.trailingAnnualRevenue || selectedCompany.dailyRevenue * 365)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Valuation
                        <MetricTooltip text="The market value of your company, calculated based on annual revenue, growth rate, profitability, tech leadership, market sentiment, and monetary standard. This represents what investors believe your company is worth." />
                    </div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.valuation)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Share Price
                        <MetricTooltip text="The current market price per share of your company's stock. Calculated as Valuation divided by 1,000,000 shares outstanding." />
                    </div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.sharePrice)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Net Worth
                        <MetricTooltip text="The total financial position of the company: Cash + Valuation + Portfolio Value - Total Debt. This represents the company's true financial worth including all assets and liabilities." />
                    </div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.netWorth)}</div>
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
            </div>
        </div>

        <!-- Cost Breakdown -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Daily Cost Breakdown</h2>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Payroll
                        <MetricTooltip text="Daily cost of human employee salaries. Higher payroll costs reflect more employees or higher salaries." />
                    </div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.payroll)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        AI Services
                        <MetricTooltip text="Daily cost of AI employee services. Includes costs for all AI tiers (Assistants, Workers, Managers, Executives)." />
                    </div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.aiServices)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Infrastructure
                        <MetricTooltip text="Daily cost of maintaining company infrastructure, including facilities, equipment, and technology systems." />
                    </div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.infrastructure)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Debt Service
                        <MetricTooltip text="Daily interest payments on company debt. This includes interest on loans and credit used." />
                    </div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.debtService)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        R&D Spending
                        <MetricTooltip text="Daily research and development expenditures. R&D spending can unlock new technologies and improve product quality." />
                    </div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.rdSpend)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Marketing
                        <MetricTooltip text="Daily marketing and advertising expenditures. Marketing spending can improve brand strength and increase revenue." />
                    </div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.marketingSpend)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Lobbying
                        <MetricTooltip text="Daily lobbying expenditures. Lobbying can influence government policies and regulations that affect your business." />
                    </div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.lobbyingSpend)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Total
                        <MetricTooltip text="Sum of all daily costs. This is the total amount the company spends each day on operations." />
                    </div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.total)}</div>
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
