<script lang="ts">
    import { currentCompany, macroState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { CurrencyDisplay } from '$lib/game/currencyDisplay';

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
</script>

{#if company && macro}
    <div class="space-y-6">
        <h2 class="text-2xl font-bold">Markets</h2>

        <!-- Portfolio -->
        <div class="game-panel p-6">
            <h3 class="text-xl font-semibold mb-4">Portfolio</h3>
            <div class="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div>
                    <div class="text-sm text-gray-400">Stock Index</div>
                    <div class="text-lg font-semibold">{company.portfolio.stock_index.toFixed(2)} shares</div>
                    <div class="text-xs text-gray-500">{formatCurrency(company.portfolio.stock_index * macro.assetPrices.stockIndex)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Bond Index</div>
                    <div class="text-lg font-semibold">{company.portfolio.bond_index.toFixed(2)} shares</div>
                    <div class="text-xs text-gray-500">{formatCurrency(company.portfolio.bond_index * macro.assetPrices.bondIndex)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Gold</div>
                    <div class="text-lg font-semibold">{company.portfolio.gold.toFixed(2)} oz</div>
                    <div class="text-xs text-gray-500">{formatCurrency(company.portfolio.gold * macro.assetPrices.gold)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Bitcoin</div>
                    <div class="text-lg font-semibold">{company.portfolio.bitcoin.toFixed(4)} ₿</div>
                    <div class="text-xs text-gray-500">{formatCurrency(company.portfolio.bitcoin * macro.assetPrices.bitcoin)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Real Estate</div>
                    <div class="text-lg font-semibold">{company.portfolio.real_estate.toFixed(2)} units</div>
                    <div class="text-xs text-gray-500">{formatCurrency(company.portfolio.real_estate * macro.assetPrices.realEstate)}</div>
                </div>
            </div>
        </div>

        <!-- Market Prices -->
        <div class="game-panel p-6">
            <h3 class="text-xl font-semibold mb-4">Current Market Prices</h3>
            <div class="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div>
                    <div class="text-sm text-gray-400">Stock Index</div>
                    <div class="text-lg font-semibold">{formatCurrency(macro.assetPrices.stockIndex)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Bond Index</div>
                    <div class="text-lg font-semibold">{formatCurrency(macro.assetPrices.bondIndex)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Gold (oz)</div>
                    <div class="text-lg font-semibold">{formatCurrency(macro.assetPrices.gold)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Bitcoin</div>
                    <div class="text-lg font-semibold">{formatCurrency(macro.assetPrices.bitcoin)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Real Estate</div>
                    <div class="text-lg font-semibold">{formatCurrency(macro.assetPrices.realEstate)}</div>
                </div>
            </div>
        </div>

        <div class="game-panel p-6">
            <div class="text-center text-gray-400">
                Trading interface and charts coming soon
            </div>
        </div>
    </div>
{:else}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading market data...</div>
    </div>
{/if}

