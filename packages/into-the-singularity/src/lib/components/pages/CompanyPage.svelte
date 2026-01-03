<script lang="ts">
    import { currentCompany, macroState, formatGameDate } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { CurrencyDisplay } from '$lib/game/currencyDisplay';
    import { INDUSTRIES, LOCATIONS } from '$lib/game/constants';
    import type { Company } from '$lib/game/types';

    $: company = $currentCompany;
    $: macro = $macroState;
    $: mode = $currencyMode;
    
    $: currencyDisplay = new CurrencyDisplay(mode);
    
    // Reactive currency formatter - updates when mode changes
    $: formatCurrency = (amount: number): string => {
        if (!macro) return `$${amount.toFixed(2)}`;
        const btcPrice = currencyDisplay.getBtcPrice(macro);
        return currencyDisplay.format(amount, btcPrice);
    };

    function getYearsInOperation(company: Company | null): number {
        if (!company || !macro) return 0;
        return macro.yearsElapsed;
    }
</script>

{#if company && macro}
    <div class="space-y-6">
        <!-- Company Overview -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Company Overview</h2>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                    <div class="text-sm text-gray-400">Company Name</div>
                    <div class="text-lg font-semibold">{company.name}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Industry</div>
                    <div class="text-lg font-semibold">{INDUSTRIES[company.industry]?.name || company.industry}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Location</div>
                    <div class="text-lg font-semibold">{LOCATIONS[company.location]?.name || company.location}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Status</div>
                    <div class="text-lg font-semibold capitalize">{company.status}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Years in Operation</div>
                    <div class="text-lg font-semibold">{getYearsInOperation(company)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Market Share</div>
                    <div class="text-lg font-semibold">{company.marketShare.toFixed(3)}%</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Product Quality</div>
                    <div class="text-lg font-semibold">{company.productQuality.toFixed(1)}/100</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Brand Strength</div>
                    <div class="text-lg font-semibold">{company.brandStrength.toFixed(1)}/100</div>
                </div>
            </div>
        </div>

        <!-- Financial Metrics -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Financial Metrics</h2>
            <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                    <div class="text-sm text-gray-400">Cash</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.cash)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Credit Line</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.creditLine)}</div>
                    <div class="text-xs text-gray-500 mt-1">
                        Available: {formatCurrency(company.creditLine - company.creditUsed)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Total Debt</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.totalDebt)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Daily Revenue</div>
                    <div class="text-lg font-semibold text-green-400">{formatCurrency(company.dailyRevenue)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Daily Costs</div>
                    <div class="text-lg font-semibold text-red-400">{formatCurrency(company.dailyCosts.total)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Daily Profit</div>
                    <div class="text-lg font-semibold">
                        {formatCurrency(company.dailyRevenue - company.dailyCosts.total)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Weekly Revenue</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.weeklyRevenue || company.dailyRevenue * 7)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Annual Revenue</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.trailingAnnualRevenue || company.dailyRevenue * 365)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Valuation</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.valuation)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Share Price</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.sharePrice)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Net Worth</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.netWorth)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Profit Margin</div>
                    <div class="text-lg font-semibold">
                        {(company.profitMargin * 100).toFixed(1)}%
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
                    <div class="text-lg font-semibold">{formatCurrency(company.dailyCosts.payroll)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">AI Services</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.dailyCosts.aiServices)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Infrastructure</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.dailyCosts.infrastructure)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Debt Service</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.dailyCosts.debtService)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">R&D Spending</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.dailyCosts.rdSpend)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Marketing</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.dailyCosts.marketingSpend)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Lobbying</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.dailyCosts.lobbyingSpend)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Total</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.dailyCosts.total)}</div>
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
                        {(company.revenueGrowthRate * 100).toFixed(1)}%
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Product Quality</div>
                    <div class="text-lg font-semibold">{company.productQuality.toFixed(1)}/100</div>
                    <div class="w-full bg-gray-700 rounded-full h-2 mt-2">
                        <div 
                            class="bg-blue-500 h-2 rounded-full" 
                            style="width: {company.productQuality}%"
                        ></div>
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Brand Strength</div>
                    <div class="text-lg font-semibold">{company.brandStrength.toFixed(1)}/100</div>
                    <div class="w-full bg-gray-700 rounded-full h-2 mt-2">
                        <div 
                            class="bg-purple-500 h-2 rounded-full" 
                            style="width: {company.brandStrength}%"
                        ></div>
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Market Share</div>
                    <div class="text-lg font-semibold">{company.marketShare.toFixed(3)}%</div>
                </div>
            </div>
        </div>
    </div>
{:else}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading company data...</div>
    </div>
{/if}

