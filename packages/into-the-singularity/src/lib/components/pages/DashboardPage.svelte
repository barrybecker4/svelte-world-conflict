<script lang="ts">
    import { currentCompany, macroState, formatGameDate } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { CurrencyDisplay } from '$lib/game/currencyDisplay';
    import { calculateLoanCost, calculateCreditAvailability } from '$lib/game/loans';

    $: company = $currentCompany;
    $: macro = $macroState;
    $: mode = $currencyMode;

    $: currencyDisplay = new CurrencyDisplay(mode);

    // Reactive currency formatter - updates when mode changes
    $: formatCurrency = (amount: number | null | undefined): string => {
        if (amount == null || isNaN(amount)) {
            return '$0.00';
        }
        if (!macro) return `$${amount.toFixed(2)}`;
        const btcPrice = currencyDisplay.getBtcPrice(macro);
        return currencyDisplay.format(amount, btcPrice);
    };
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
                    <div class="text-lg font-semibold">{company.industry}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Location</div>
                    <div class="text-lg font-semibold">{company.location}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Status</div>
                    <div class="text-lg font-semibold capitalize">{company.status}</div>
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
                <div>
                    <div class="text-sm text-gray-400">Revenue Growth</div>
                    <div class="text-lg font-semibold">
                        {(company.revenueGrowthRate * 100).toFixed(1)}%
                    </div>
                </div>
            </div>
        </div>

        <!-- Financials -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Financials</h2>
            <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                    <div class="text-sm text-gray-400">Daily Revenue</div>
                    <div class="text-lg font-semibold text-green-400">
                        {formatCurrency(company.dailyRevenue)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Daily Costs</div>
                    <div class="text-lg font-semibold text-red-400">
                        {formatCurrency(company.dailyCosts.total)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Daily Profit</div>
                    <div class="text-lg font-semibold">
                        {formatCurrency(company.dailyRevenue - company.dailyCosts.total)}
                    </div>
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
                    <div class="text-sm text-gray-400">Profit Margin</div>
                    <div class="text-lg font-semibold">
                        {(company.profitMargin * 100).toFixed(1)}%
                    </div>
                </div>
            </div>
        </div>

        <!-- Workforce -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Workforce</h2>
            <div class="grid grid-cols-2 gap-4">
                <div>
                    <div class="text-sm text-gray-400">Human Employees</div>
                    <div class="text-lg font-semibold">{company.humanEmployees}</div>
                    <div class="text-xs text-gray-500 mt-1">
                        Morale: {company.humanWorkforce.morale.toFixed(1)}/100
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">AI Employees</div>
                    <div class="text-lg font-semibold">
                        {company.aiEmployees.assistants +
                         company.aiEmployees.workers +
                         company.aiEmployees.managers +
                         company.aiEmployees.executives}
                    </div>
                    <div class="text-xs text-gray-500 mt-1">
                        Assistants: {company.aiEmployees.assistants} |
                        Workers: {company.aiEmployees.workers} |
                        Managers: {company.aiEmployees.managers} |
                        Executives: {company.aiEmployees.executives}
                    </div>
                </div>
            </div>
        </div>

        <!-- Portfolio -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Portfolio</h2>
            <div class="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div>
                    <div class="text-sm text-gray-400">Stock Index</div>
                    <div class="text-lg font-semibold">
                        {company.portfolio.stock_index.toFixed(2)} shares
                    </div>
                    <div class="text-xs text-gray-500">
                        {formatCurrency(company.portfolio.stock_index * macro.assetPrices.stockIndex)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Bond Index</div>
                    <div class="text-lg font-semibold">
                        {company.portfolio.bond_index.toFixed(2)} shares
                    </div>
                    <div class="text-xs text-gray-500">
                        {formatCurrency(company.portfolio.bond_index * macro.assetPrices.bondIndex)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Gold</div>
                    <div class="text-lg font-semibold">
                        {company.portfolio.gold.toFixed(2)} oz
                    </div>
                    <div class="text-xs text-gray-500">
                        {formatCurrency(company.portfolio.gold * macro.assetPrices.gold)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Bitcoin</div>
                    <div class="text-lg font-semibold">
                        {company.portfolio.bitcoin.toFixed(4)} ₿
                    </div>
                    <div class="text-xs text-gray-500">
                        {formatCurrency(company.portfolio.bitcoin * macro.assetPrices.bitcoin)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Real Estate</div>
                    <div class="text-lg font-semibold">
                        {company.portfolio.real_estate.toFixed(2)} units
                    </div>
                    <div class="text-xs text-gray-500">
                        {formatCurrency(company.portfolio.real_estate * macro.assetPrices.realEstate)}
                    </div>
                </div>
            </div>
        </div>

        <!-- Credit & Loans -->
        {#if macro}
            {@const loanAnalysis = calculateLoanCost(1_000_000, macro.interestRate + 0.02, macro)}
            {@const availableCredit = calculateCreditAvailability(company, macro)}
            <div class="game-panel p-6">
                <h2 class="text-2xl font-bold mb-4">Credit & Loans</h2>
                <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <div>
                        <div class="text-sm text-gray-400">Credit Line</div>
                        <div class="text-lg font-semibold">{formatCurrency(company.creditLine)}</div>
                        <div class="text-xs text-gray-500">
                            Available: {formatCurrency(company.creditLine - company.creditUsed)}
                        </div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400">Total Debt</div>
                        <div class="text-lg font-semibold">{formatCurrency(company.totalDebt)}</div>
                        <div class="text-xs text-gray-500">
                            Interest Rate: {(macro.interestRate * 100).toFixed(1)}%
                        </div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400">Loan Attractiveness</div>
                        <div class="text-lg font-semibold">
                            {loanAnalysis.attractive ? '✓ Attractive' : '✗ Expensive'}
                        </div>
                        <div class="text-xs text-gray-500">
                            Real Cost: {(loanAnalysis.realCost * 100).toFixed(1)}%
                        </div>
                    </div>
                </div>
                {#if macro.monetaryStandard === 'bitcoin'}
                    <div class="mt-4 p-3 bg-orange-900/30 border border-orange-700 rounded">
                        <div class="text-sm text-orange-300">
                            ⚠️ Under Bitcoin standard, borrowing is expensive. Real cost includes BTC appreciation.
                            Credit requires Bitcoin collateral.
                        </div>
                    </div>
                {/if}
            </div>
        {/if}

        <!-- Macro Indicators -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">World Economy</h2>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                    <div class="text-sm text-gray-400">GDP Growth</div>
                    <div class="text-lg font-semibold">
                        {(macro.gdpGrowthRate * 100).toFixed(1)}%
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">
                        {macro.monetaryStandard === 'bitcoin' ? 'Deflation' : 'Inflation'}
                    </div>
                    <div class="text-lg font-semibold">
                        {macro.monetaryStandard === 'bitcoin'
                            ? `-${(macro.btcDeflationRate * 100).toFixed(1)}%`
                            : `+${(macro.inflationRate * 100).toFixed(1)}%`}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Unemployment</div>
                    <div class="text-lg font-semibold">
                        {(macro.unemploymentRate * 100).toFixed(1)}%
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Monetary Standard</div>
                    <div class="text-lg font-semibold capitalize flex items-center gap-2">
                        {macro.monetaryStandard === 'bitcoin' ? '₿' : macro.monetaryStandard === 'transitional' ? '⚡' : '$'}
                        {macro.monetaryStandard}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Market Sentiment</div>
                    <div class="text-lg font-semibold">
                        {(macro.marketSentiment * 100).toFixed(0)}/100
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Bitcoin Adoption</div>
                    <div class="text-lg font-semibold">
                        {macro.bitcoinAdoption.toFixed(1)}%
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Fiat Confidence</div>
                    <div class="text-lg font-semibold">
                        {macro.fiatConfidence.toFixed(1)}/100
                    </div>
                </div>
            </div>
        </div>

        <!-- Asset Prices -->
        <div class="game-panel p-6">
            <h2 class="text-2xl font-bold mb-4">Asset Prices</h2>
            <div class="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div>
                    <div class="text-sm text-gray-400">Stock Index</div>
                    <div class="text-lg font-semibold">
                        {formatCurrency(macro.assetPrices.stockIndex)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Bond Index</div>
                    <div class="text-lg font-semibold">
                        {formatCurrency(macro.assetPrices.bondIndex)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Gold (oz)</div>
                    <div class="text-lg font-semibold">
                        {formatCurrency(macro.assetPrices.gold)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Bitcoin</div>
                    <div class="text-lg font-semibold">
                        {formatCurrency(macro.assetPrices.bitcoin)}
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Real Estate</div>
                    <div class="text-lg font-semibold">
                        {formatCurrency(macro.assetPrices.realEstate)}
                    </div>
                </div>
            </div>
        </div>
    </div>
{:else}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading dashboard...</div>
    </div>
{/if}
