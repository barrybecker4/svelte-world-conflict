<script lang="ts">
    import type { Company, MacroState } from '$lib/game/types';
    import { MetricTooltip, CurrencyAmount, CashAmountSlider } from 'shared-ui';
    import { MIN_SHARES_OUTSTANDING } from '$lib/game/constants/gameConstants';

    interface Props {
        company: Company;
        macro: MacroState | null;
        formatSharePrice: (amount: number | null | undefined) => string;
        formatCurrency: (amount: number | null | undefined) => string;
        buybackAmount: number;
        onBuybackAmountChange: (value: number) => void;
        maxBuybackAmount: number | undefined;
        buybackPreview: { error?: string; sharesRetired?: number; newPrice?: number; valid?: boolean } | null;
        buybackError: string | null;
        isBuybackSubmitting: boolean;
        onExecuteBuyback: () => void;
    }

    let {
        company,
        macro,
        formatSharePrice,
        formatCurrency,
        buybackAmount,
        onBuybackAmountChange,
        maxBuybackAmount,
        buybackPreview,
        buybackError,
        isBuybackSubmitting,
        onExecuteBuyback
    }: Props = $props();

    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const currencyScaleMode = $derived(isBitcoinStandard ? ('compact' as const) : ('usdFiat' as const));
</script>

{#if company?.status === 'active' && company?.sharePrice > 0}
    <div class="game-panel p-4">
        <h3 class="text-lg font-semibold mb-2 flex items-center gap-1">
            Stock Buyback
            <MetricTooltip text="Spend cash to repurchase and retire shares. Reduces shares outstanding and raises the price per share." />
        </h3>
        <div class="flex flex-wrap items-end gap-3">
            <div class="flex-1 min-w-[200px]">
                <CashAmountSlider
                    id="buyback-amount"
                    label="Amount to spend"
                    cashBalance={company.cash}
                    value={buybackAmount}
                    onValueChange={onBuybackAmountChange}
                    formatCurrency={formatCurrency}
                    maxAmountOverride={maxBuybackAmount}
                    scaleTooltipMode={currencyScaleMode}
                />
            </div>
            {#if buybackPreview}
                {#if buybackPreview.error}
                    <p class="text-amber-400 text-xs">{buybackPreview.error}</p>
                {/if}
                {#if buybackPreview.sharesRetired != null && buybackPreview.newPrice != null}
                    <p class="text-xs text-gray-400">
                        Retires {buybackPreview.sharesRetired.toLocaleString()} shares. New price: <CurrencyAmount
                            value={formatSharePrice(buybackPreview.newPrice)}
                            scaleAmount={buybackPreview.newPrice}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    </p>
                {/if}
            {/if}
            <button
                class="px-4 py-2 bg-amber-600 hover:bg-amber-700 rounded font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isBuybackSubmitting || buybackAmount <= 0 || !buybackPreview?.valid || !!buybackPreview?.error}
                onclick={onExecuteBuyback}
            >
                {isBuybackSubmitting ? 'Executing...' : 'Execute Buyback'}
            </button>
        </div>
        {#if buybackError}
            <p class="text-red-400 text-xs mt-1">{buybackError}</p>
        {/if}
        <p class="text-xs text-gray-500 mt-1">
            Max: <CurrencyAmount
                value={formatCurrency(company.cash)}
                scaleAmount={company.cash}
                scaleTooltipMode={currencyScaleMode}
            />. Min shares after buyback: {MIN_SHARES_OUTSTANDING.toLocaleString()}.
        </p>
    </div>
{/if}
