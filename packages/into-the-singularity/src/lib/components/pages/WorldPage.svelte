<script lang="ts">
    import { macroState, formatGameDate, gameState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { CurrencyDisplay } from '$lib/game/currencyDisplay';

    $: macro = $macroState;
    $: state = $gameState;
    $: mode = $currencyMode;
    
    $: currencyDisplay = new CurrencyDisplay(mode);

    // Reactive currency formatter - updates when mode changes
    $: formatCurrency = (amount: number): string => {
        if (!macro) return `$${amount.toFixed(2)}`;
        const btcPrice = currencyDisplay.getBtcPrice(macro);
        return currencyDisplay.format(amount, btcPrice);
    };
</script>

{#if macro && state}
    <div class="space-y-6">
        <h2 class="text-2xl font-bold">World Economy</h2>

        <!-- Macro Indicators -->
        <div class="game-panel p-6">
            <h3 class="text-xl font-semibold mb-4">Economic Indicators</h3>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                    <div class="text-sm text-gray-400">GDP Growth Rate</div>
                    <div class="text-lg font-semibold">{(macro.gdpGrowthRate * 100).toFixed(1)}%</div>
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
                    <div class="text-lg font-semibold">{(macro.unemploymentRate * 100).toFixed(1)}%</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Interest Rate</div>
                    <div class="text-lg font-semibold">{(macro.interestRate * 100).toFixed(1)}%</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Market Sentiment</div>
                    <div class="text-lg font-semibold">{(macro.marketSentiment * 100).toFixed(0)}/100</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Bitcoin Adoption</div>
                    <div class="text-lg font-semibold">{macro.bitcoinAdoption.toFixed(1)}%</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Fiat Confidence</div>
                    <div class="text-lg font-semibold">{macro.fiatConfidence.toFixed(1)}/100</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Monetary Standard</div>
                    <div class="text-lg font-semibold capitalize flex items-center gap-2">
                        {macro.monetaryStandard === 'bitcoin' ? '₿' : macro.monetaryStandard === 'transitional' ? '⚡' : '$'}
                        {macro.monetaryStandard}
                    </div>
                </div>
            </div>
        </div>

        <!-- Global Statistics -->
        <div class="game-panel p-6">
            <h3 class="text-xl font-semibold mb-4">Global Statistics</h3>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                    <div class="text-sm text-gray-400">Global Population</div>
                    <div class="text-lg font-semibold">{(macro.globalPopulation / 1_000_000_000).toFixed(2)}B</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Life Expectancy</div>
                    <div class="text-lg font-semibold">{macro.lifeExpectancy.toFixed(0)} years</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Global AI Population</div>
                    <div class="text-lg font-semibold">{(macro.globalAIPopulation.total / 1_000_000).toFixed(2)}M</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Years Elapsed</div>
                    <div class="text-lg font-semibold">{macro.yearsElapsed}</div>
                </div>
            </div>
        </div>

        <!-- Events -->
        <div class="game-panel p-6">
            <h3 class="text-xl font-semibold mb-4">Recent Events</h3>
            {#if state.events && state.events.length > 0}
                <div class="space-y-2">
                    {#each state.events.slice(-5).reverse() as event}
                        <div class="border border-gray-700 rounded p-3">
                            <div class="font-semibold">{event.name || 'Event'}</div>
                            <div class="text-sm text-gray-400">{event.description || 'No description'}</div>
                        </div>
                    {/each}
                </div>
            {:else}
                <div class="text-gray-400">No recent events</div>
            {/if}
        </div>
    </div>
{:else}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading world data...</div>
    </div>
{/if}

