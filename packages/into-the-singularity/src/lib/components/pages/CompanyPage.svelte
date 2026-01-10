<script lang="ts">
    import { gameState, currentCompany, macroState, formatGameDate } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { CurrencyDisplay } from '$lib/game/currencyDisplay';
    import { INDUSTRIES, LOCATIONS } from '$lib/game/constants';
    import { page } from '$app/stores';
    import type { Company } from '$lib/game/types';

    $: state = $gameState;
    $: company = $currentCompany;
    $: macro = $macroState;
    $: mode = $currencyMode;
    $: gameId = $page.params.gameId;
    $: playerId = typeof window !== 'undefined'
        ? JSON.parse(localStorage.getItem(`its_player_${gameId}`) || '{}')?.playerId
        : null;

    $: currencyDisplay = new CurrencyDisplay(mode);

    // Get all companies and current player's company
    $: allCompanies = state ? Array.from(state.companies.values()) : [];
    $: currentPlayerCompany = allCompanies.find(c => c.founderId === playerId) || company;
    $: selectedCompanyId = currentPlayerCompany?.id || (allCompanies.length > 0 ? allCompanies[0].id : null);
    $: selectedCompany = allCompanies.find(c => c.id === selectedCompanyId) || currentPlayerCompany;
    $: isEditable = selectedCompany?.founderId === playerId;

    // Reactive currency formatter - updates when mode changes
    $: formatCurrency = (amount: number | null | undefined): string => {
        if (amount == null || isNaN(amount)) {
            return '$0.00';
        }
        if (!macro) return `$${amount.toFixed(2)}`;
        const btcPrice = currencyDisplay.getBtcPrice(macro);
        return currencyDisplay.format(amount, btcPrice);
    };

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
        <!-- Company Tabs -->
        {#if allCompanies.length > 1}
            <div class="game-panel p-4">
                <div class="flex gap-2 border-b border-gray-700">
                    {#each allCompanies as comp}
                        <button
                            on:click={() => selectCompany(comp.id)}
                            class="px-4 py-2 text-sm font-medium border-b-2 transition-colors {selectedCompanyId === comp.id 
                                ? 'border-blue-500 text-blue-400' 
                                : 'border-transparent text-gray-400 hover:text-gray-300'}"
                        >
                            {comp.name}
                            {#if comp.founderId === playerId}
                                <span class="ml-2 text-xs text-gray-500">(You)</span>
                            {/if}
                        </button>
                    {/each}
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
