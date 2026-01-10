<script lang="ts">
    import { gameState, currentCompany, macroState, formatGameDate } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { CurrencyDisplay } from '$lib/game/currencyDisplay';
    import { INDUSTRIES, LOCATIONS } from '$lib/game/constants';
    import { page } from '$app/stores';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import type { Company, GameState, MacroState, PlayerRecord } from '$lib/game/types';
    import type { CurrencyMode } from '$lib/game/currencyDisplay';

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

    const currencyDisplay = $derived(new CurrencyDisplay(mode));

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
    function formatCurrency(amount: number | null | undefined): string {
        if (amount == null || isNaN(amount)) {
            return '$0.00';
        }
        if (!macro) return `$${amount.toFixed(2)}`;
        const btcPrice = currencyDisplay.getBtcPrice(macro);
        return currencyDisplay.format(amount, btcPrice);
    }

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
                    <div class="text-sm text-gray-400">Market Share</div>
                    <div class="text-lg font-semibold">{selectedCompany.marketShare.toFixed(3)}%</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Product Quality</div>
                    <div class="text-lg font-semibold">{selectedCompany.productQuality.toFixed(1)}/100</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Brand Strength</div>
                    <div class="text-lg font-semibold">{selectedCompany.brandStrength.toFixed(1)}/100</div>
                </div>
            </div>
        </div>

        <!-- Workforce -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Workforce</h2>
            <div class="grid grid-cols-2 gap-4">
                <div>
                    <div class="text-sm text-gray-400">Human Employees</div>
                    <div class="text-lg font-semibold">{selectedCompany.humanEmployees}</div>
                    <div class="text-xs text-gray-500 mt-1">
                        Morale: {selectedCompany.humanWorkforce.morale.toFixed(1)}/100
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">AI Employees</div>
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
                    <div class="text-sm text-gray-400">Cash</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.cash)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Credit Line</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.creditLine)}</div>
                    <div class="text-xs text-gray-500 mt-1">
                        Available: {formatCurrency(selectedCompany.creditLine - selectedCompany.creditUsed)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Total Debt</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.totalDebt)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Daily Revenue</div>
                    <div class="text-lg font-semibold text-green-400">{formatCurrency(selectedCompany.dailyRevenue)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Daily Costs</div>
                    <div class="text-lg font-semibold text-red-400">{formatCurrency(selectedCompany.dailyCosts.total)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Daily Profit</div>
                    <div class="text-lg font-semibold">
                        {formatCurrency(selectedCompany.dailyRevenue - selectedCompany.dailyCosts.total)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Weekly Revenue</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.weeklyRevenue || selectedCompany.dailyRevenue * 7)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Annual Revenue</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.trailingAnnualRevenue || selectedCompany.dailyRevenue * 365)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Valuation</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.valuation)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Share Price</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.sharePrice)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Net Worth</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.netWorth)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Profit Margin</div>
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
                    <div class="text-sm text-gray-400">Payroll</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.payroll)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">AI Services</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.aiServices)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Infrastructure</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.infrastructure)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Debt Service</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.debtService)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">R&D Spending</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.rdSpend)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Marketing</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.marketingSpend)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Lobbying</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.lobbyingSpend)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Total</div>
                    <div class="text-lg font-semibold">{formatCurrency(selectedCompany.dailyCosts.total)}</div>
                </div>
            </div>
        </div>

        <!-- Performance Indicators -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Performance Indicators</h2>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                    <div class="text-sm text-gray-400">Revenue Growth Rate</div>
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
