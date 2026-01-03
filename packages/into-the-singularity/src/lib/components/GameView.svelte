<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { gameState, currentCompany, macroState, formatGameDate, updateGameState } from '$lib/stores/gameState';
    import { currencyMode, toggleCurrencyMode } from '$lib/stores/currencyDisplay';
    import { CurrencyDisplay } from '$lib/game/currencyDisplay';
    import { calculateLoanCost, calculateCreditAvailability } from '$lib/game/loans';
    import { SimulationEngine } from '$lib/game/SimulationEngine';
    import type { GameState, Company } from '$lib/game/types';

    let engine: SimulationEngine | null = null;
    let timeRate = 5;

    $: state = $gameState;
    $: company = $currentCompany;
    $: macro = $macroState;
    $: mode = $currencyMode;
    
    // Create reactive currency display instance
    $: currencyDisplay = new CurrencyDisplay(mode);
    
    // Pre-compute formatted values for top bar (ensures reactivity)
    $: formattedCash = macro ? currencyDisplay.format(company?.cash || 0, currencyDisplay.getBtcPrice(macro)) : `$${(company?.cash || 0).toFixed(2)}`;
    $: formattedNetWorth = macro ? currencyDisplay.format(company?.netWorth || 0, currencyDisplay.getBtcPrice(macro)) : `$${(company?.netWorth || 0).toFixed(2)}`;

    onMount(() => {
        if (state) {
            engine = new SimulationEngine(state, (updatedState) => {
                updateGameState(updatedState);
            });
            engine.start();
            
            // Update time rate from state
            timeRate = state.timeControl.calculateActualRate();
        }
    });

    onDestroy(() => {
        if (engine) {
            engine.stop();
        }
    });

    function handleTimeRateChange(event: Event) {
        const target = event.target as HTMLInputElement;
        const newRate = parseFloat(target.value);
        timeRate = newRate;
        
        if (state && company) {
            // Update player's time vote
            state.timeControl.setPlayerVote(company.founderId, newRate);
        }
    }

    // Currency formatter - must be called with mode in the expression for reactivity
    // Svelte needs to see mode referenced in the template to track changes
    function formatCurrencyReactive(amount: number): string {
        if (!macro) return `$${amount.toFixed(2)}`;
        const display = new CurrencyDisplay(mode);
        const btcPrice = display.getBtcPrice(macro);
        return display.format(amount, btcPrice);
    }
</script>

{#if state && company}
    <div class="h-screen flex flex-col bg-gray-900 text-white">
        <!-- Top Bar -->
        <div class="bg-gray-800 border-b border-gray-700 p-4">
            <div class="flex items-center justify-between">
                <div class="flex items-center gap-6">
                    <div>
                        <div class="text-sm text-gray-400">Date</div>
                        <div class="text-lg font-semibold">{formatGameDate(state.currentDate)}</div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400">Time Rate</div>
                        <div class="flex items-center gap-2">
                            <input
                                type="range"
                                min="0"
                                max="10"
                                step="0.1"
                                value={timeRate}
                                on:input={handleTimeRateChange}
                                class="w-32"
                            />
                            <span class="text-sm">{timeRate.toFixed(1)} days/sec</span>
                        </div>
                    </div>
                </div>
                <div class="flex items-center gap-6">
                    <div>
                        <div class="text-sm text-gray-400">Cash</div>
                        <div class="text-lg font-semibold">{formattedCash}</div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400">Net Worth</div>
                        <div class="text-lg font-semibold">{formattedNetWorth}</div>
                    </div>
                    <div>
                        <button
                            on:click={toggleCurrencyMode}
                            class="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded text-sm font-medium transition-colors"
                            title="Toggle currency display"
                        >
                            {mode === 'fiat' ? '$ USD' : '₿ BTC'}
                        </button>
                    </div>
                </div>
            </div>
        </div>

        <!-- Main Content -->
        <div class="flex flex-1 overflow-hidden">
            <!-- Left Sidebar -->
            <div class="w-64 bg-gray-800 border-r border-gray-700 p-4">
                <nav class="space-y-2">
                    <div class="text-xs uppercase text-gray-500 font-semibold mb-2">Navigation</div>
                    <a href="#" class="block px-3 py-2 rounded bg-gray-700 text-blue-400">Dashboard</a>
                    <a href="#" class="block px-3 py-2 rounded hover:bg-gray-700">Company</a>
                    <a href="#" class="block px-3 py-2 rounded hover:bg-gray-700">Allocate</a>
                    <a href="#" class="block px-3 py-2 rounded hover:bg-gray-700">Workforce</a>
                    <a href="#" class="block px-3 py-2 rounded hover:bg-gray-700">Research</a>
                    <a href="#" class="block px-3 py-2 rounded hover:bg-gray-700">Markets</a>
                    <a href="#" class="block px-3 py-2 rounded hover:bg-gray-700">World</a>
                </nav>
            </div>

            <!-- Main Panel -->
            <div class="flex-1 overflow-y-auto p-6">
                <div class="max-w-4xl mx-auto space-y-6">
                    <!-- Company Overview -->
                    <div class="game-panel p-6">
                        <h2 class="text-2xl font-bold mb-4">Company Overview</h2>
                        <div class="grid grid-cols-2 gap-4">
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
                        <div class="grid grid-cols-3 gap-4">
                            <div>
                                <div class="text-sm text-gray-400">Daily Revenue</div>
                                <div class="text-lg font-semibold text-green-400">
                                    {mode && formatCurrencyReactive(company.dailyRevenue)}
                                </div>
                            </div>
                            <div>
                                <div class="text-sm text-gray-400">Daily Costs</div>
                                <div class="text-lg font-semibold text-red-400">
                                    {mode && formatCurrencyReactive(company.dailyCosts.total)}
                                </div>
                            </div>
                            <div>
                                <div class="text-sm text-gray-400">Daily Profit</div>
                                <div class="text-lg font-semibold">
                                    {mode && formatCurrencyReactive(company.dailyRevenue - company.dailyCosts.total)}
                                </div>
                            </div>
                            <div>
                                <div class="text-sm text-gray-400">Valuation</div>
                                <div class="text-lg font-semibold">{mode && formatCurrencyReactive(company.valuation)}</div>
                            </div>
                            <div>
                                <div class="text-sm text-gray-400">Share Price</div>
                                <div class="text-lg font-semibold">${company.sharePrice.toFixed(2)}</div>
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
                                    Morale: {company.humanWorkforce.morale}/100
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
                        <div class="grid grid-cols-3 gap-4">
                            <div>
                                <div class="text-sm text-gray-400">Stock Index</div>
                                <div class="text-lg font-semibold">
                                    {company.portfolio.stock_index.toFixed(2)} shares
                                </div>
                                <div class="text-xs text-gray-500">
                                    {mode && formatCurrencyReactive(company.portfolio.stock_index * (macro?.assetPrices.stockIndex || 0))}
                                </div>
                            </div>
                            <div>
                                <div class="text-sm text-gray-400">Bond Index</div>
                                <div class="text-lg font-semibold">
                                    {company.portfolio.bond_index.toFixed(2)} shares
                                </div>
                                <div class="text-xs text-gray-500">
                                    {mode && formatCurrencyReactive(company.portfolio.bond_index * (macro?.assetPrices.bondIndex || 0))}
                                </div>
                            </div>
                            <div>
                                <div class="text-sm text-gray-400">Gold</div>
                                <div class="text-lg font-semibold">
                                    {company.portfolio.gold.toFixed(2)} oz
                                </div>
                                <div class="text-xs text-gray-500">
                                    {mode && formatCurrencyReactive(company.portfolio.gold * (macro?.assetPrices.gold || 0))}
                                </div>
                            </div>
                            <div>
                                <div class="text-sm text-gray-400">Bitcoin</div>
                                <div class="text-lg font-semibold">
                                    {company.portfolio.bitcoin.toFixed(4)} ₿
                                </div>
                                <div class="text-xs text-gray-500">
                                    {mode && formatCurrencyReactive(company.portfolio.bitcoin * (macro?.assetPrices.bitcoin || 0))}
                                </div>
                            </div>
                            <div>
                                <div class="text-sm text-gray-400">Real Estate</div>
                                <div class="text-lg font-semibold">
                                    {company.portfolio.real_estate.toFixed(2)} units
                                </div>
                                <div class="text-xs text-gray-500">
                                    {mode && formatCurrencyReactive(company.portfolio.real_estate * (macro?.assetPrices.realEstate || 0))}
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
                            <div class="grid grid-cols-3 gap-4">
                                <div>
                                    <div class="text-sm text-gray-400">Credit Line</div>
                                    <div class="text-lg font-semibold">{mode && formatCurrencyReactive(company.creditLine)}</div>
                                    <div class="text-xs text-gray-500">
                                        Available: {mode && formatCurrencyReactive(company.creditLine - company.creditUsed)}
                                    </div>
                                </div>
                                <div>
                                    <div class="text-sm text-gray-400">Total Debt</div>
                                    <div class="text-lg font-semibold">{mode && formatCurrencyReactive(company.totalDebt)}</div>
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
                    {#if macro}
                        <div class="game-panel p-6">
                            <h2 class="text-2xl font-bold mb-4">World Economy</h2>
                            <div class="grid grid-cols-4 gap-4">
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
                            <div class="grid grid-cols-5 gap-4">
                                <div>
                                    <div class="text-sm text-gray-400">Stock Index</div>
                                    <div class="text-lg font-semibold">
                                        {mode && formatCurrencyReactive(macro.assetPrices.stockIndex)}
                                    </div>
                                </div>
                                <div>
                                    <div class="text-sm text-gray-400">Bond Index</div>
                                    <div class="text-lg font-semibold">
                                        {mode && formatCurrencyReactive(macro.assetPrices.bondIndex)}
                                    </div>
                                </div>
                                <div>
                                    <div class="text-sm text-gray-400">Gold (oz)</div>
                                    <div class="text-lg font-semibold">
                                        {mode && formatCurrencyReactive(macro.assetPrices.gold)}
                                    </div>
                                </div>
                                <div>
                                    <div class="text-sm text-gray-400">Bitcoin</div>
                                    <div class="text-lg font-semibold">
                                        {mode && formatCurrencyReactive(macro.assetPrices.bitcoin)}
                                    </div>
                                </div>
                                <div>
                                    <div class="text-sm text-gray-400">Real Estate</div>
                                    <div class="text-lg font-semibold">
                                        {mode && formatCurrencyReactive(macro.assetPrices.realEstate)}
                                    </div>
                                </div>
                            </div>
                        </div>
                    {/if}
                </div>
            </div>
        </div>
    </div>
{:else}
    <div class="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div>Loading game...</div>
    </div>
{/if}

