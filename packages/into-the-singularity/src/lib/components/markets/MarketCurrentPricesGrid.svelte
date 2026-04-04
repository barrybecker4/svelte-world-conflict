<script lang="ts">
    import { MetricTooltip, CurrencyAmount } from 'shared-ui';
    import type { MacroState } from '$lib/game/types';
    import { getUsdFiatScaleTooltip } from '$lib/utils/compactNumberFormatting';

    interface Props {
        macro: MacroState;
        isBitcoinStandard: boolean;
        formatCurrency: (amount: number | null | undefined) => string;
        hasChartHistory: boolean;
    }

    let { macro, isBitcoinStandard, formatCurrency, hasChartHistory }: Props = $props();
</script>

<div
    class="flex-shrink-0 {hasChartHistory ? 'mt-4 pt-4 border-t border-gray-600/50' : ''}"
>
    <h3 class="text-lg font-semibold mb-2">Current Market Prices</h3>
    <div class="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div>
            <div class="text-xs text-gray-400 flex items-center">
                Stock Index
                <MetricTooltip
                    text="Current market price of the stock index. Stocks represent ownership in companies and their prices fluctuate with market conditions and economic performance."
                />
            </div>
            <div class="text-base font-semibold">
                <CurrencyAmount
                    value={formatCurrency(macro.assetPrices.stockIndex)}
                    title={!isBitcoinStandard ? (getUsdFiatScaleTooltip(macro.assetPrices.stockIndex) ?? undefined) : undefined}
                />
            </div>
        </div>
        <div>
            <div class="text-xs text-gray-400 flex items-center">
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
                    title={!isBitcoinStandard ? (getUsdFiatScaleTooltip(macro.assetPrices.bondIndex) ?? undefined) : undefined}
                />
            </div>
        </div>
        <div>
            <div class="text-xs text-gray-400 flex items-center">
                Gold (oz)
                <MetricTooltip
                    text="Current market price of one ounce of gold. Gold is a traditional store of value and hedge against inflation."
                />
            </div>
            <div class="text-base font-semibold">
                <CurrencyAmount
                    value={formatCurrency(macro.assetPrices.gold)}
                    title={!isBitcoinStandard ? (getUsdFiatScaleTooltip(macro.assetPrices.gold) ?? undefined) : undefined}
                />
            </div>
        </div>
        <div>
            <div class="text-xs text-gray-400 flex items-center">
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
                        title={!isBitcoinStandard ? (getUsdFiatScaleTooltip(macro.assetPrices.bitcoin) ?? undefined) : undefined}
                    />
                {/if}
            </div>
        </div>
        <div>
            <div class="text-xs text-gray-400 flex items-center">
                Real Estate
                <MetricTooltip
                    text="Current market price per unit of real estate. Real estate values are influenced by economic conditions, interest rates, and population growth."
                />
            </div>
            <div class="text-base font-semibold">
                <CurrencyAmount
                    value={formatCurrency(macro.assetPrices.realEstate)}
                    title={!isBitcoinStandard ? (getUsdFiatScaleTooltip(macro.assetPrices.realEstate) ?? undefined) : undefined}
                />
            </div>
        </div>
    </div>
</div>
