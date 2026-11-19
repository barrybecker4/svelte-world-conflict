<script lang="ts">
    import { MetricTooltip, CurrencyAmount } from 'shared-ui';
    import type { MacroState } from '#lib/game/types.js';
    interface Props {
        macro: MacroState;
        isBitcoinStandard: boolean;
        formatCurrency: (amount: number | null | undefined) => string;
        hasChartHistory: boolean;
    }

    let { macro, isBitcoinStandard, formatCurrency, hasChartHistory }: Props = $props();
</script>

<div class="flex-shrink-0 {hasChartHistory ? 'mt-4 border-t border-gray-600/50 pt-4' : ''}">
    <h3 class="mb-2 text-lg font-semibold">Current Market Prices</h3>
    <div class="grid grid-cols-2 gap-3 md:grid-cols-5">
        <div>
            <div class="flex items-center text-xs text-gray-400">
                Stock Index
                <MetricTooltip
                    text="Current market price of the stock index. Stocks represent ownership in companies and their prices fluctuate with market conditions and economic performance."
                />
            </div>
            <div class="text-base font-semibold">
                <CurrencyAmount
                    value={formatCurrency(macro.assetPrices.stockIndex)}
                    scaleAmount={macro.assetPrices.stockIndex}
                    scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                />
            </div>
        </div>
        <div>
            <div class="flex items-center text-xs text-gray-400">
                <span class={isBitcoinStandard ? 'line-through' : ''}>Bond Index</span>
                <MetricTooltip
                    text={isBitcoinStandard
                        ? 'Not tradable under Bitcoin standard: governments using hard money cannot borrow by printing; funding is via taxation only.'
                        : 'Current market price of the bond index. Bonds are debt securities that pay interest. Prices are inversely related to interest rates.'}
                />
            </div>
            <div class="text-base font-semibold">
                <CurrencyAmount
                    value={formatCurrency(macro.assetPrices.bondIndex)}
                    scaleAmount={macro.assetPrices.bondIndex}
                    scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                />
            </div>
        </div>
        <div>
            <div class="flex items-center text-xs text-gray-400">
                Gold (oz)
                <MetricTooltip
                    text="Current market price of one ounce of gold. Gold is a traditional store of value and hedge against inflation."
                />
            </div>
            <div class="text-base font-semibold">
                <CurrencyAmount
                    value={formatCurrency(macro.assetPrices.gold)}
                    scaleAmount={macro.assetPrices.gold}
                    scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                />
            </div>
        </div>
        <div>
            <div class="flex items-center text-xs text-gray-400">
                {#if isBitcoinStandard}
                    Cash
                    <MetricTooltip
                        text="Under Bitcoin standard all values are denominated in BTC. Cash is the unit of account."
                    />
                {:else}
                    Bitcoin
                    <MetricTooltip
                        text="Current market price of Bitcoin. Bitcoin is a decentralized digital currency with a fixed supply, making it a deflationary asset."
                    />
                {/if}
            </div>
            <div class="text-base font-semibold">
                {#if isBitcoinStandard}
                    <CurrencyAmount value="₿1" />
                {:else}
                    <CurrencyAmount
                        value={formatCurrency(macro.assetPrices.bitcoin)}
                        scaleAmount={macro.assetPrices.bitcoin}
                    />
                {/if}
            </div>
        </div>
        <div>
            <div class="flex items-center text-xs text-gray-400">
                Real Estate
                <MetricTooltip
                    text="Current market price per unit of real estate. Real estate values are influenced by economic conditions, interest rates, and population growth."
                />
            </div>
            <div class="text-base font-semibold">
                <CurrencyAmount
                    value={formatCurrency(macro.assetPrices.realEstate)}
                    scaleAmount={macro.assetPrices.realEstate}
                    scaleTooltipMode={isBitcoinStandard ? 'compact' : 'usdFiat'}
                />
            </div>
        </div>
    </div>
</div>
