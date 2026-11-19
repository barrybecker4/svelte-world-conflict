<script lang="ts">
    import type { Company, MacroState } from '#lib/game/types.js';
    import { MetricTooltip, CurrencyAmount, CashAmountSlider } from 'shared-ui';
    import { MIN_SHARES_OUTSTANDING } from '#lib/game/constants/gameConstants.js';

    const TOOLTIP_BUYBACK =
        'Spend cash to repurchase and retire shares. Reduces shares outstanding and raises the price per share.';

    interface Props {
        company: Company;
        macro: MacroState | null;
        formatCurrency: (amount: number | null | undefined) => string;
        buybackAmount: number;
        onBuybackAmountChange: (value: number) => void;
        maxBuybackAmount: number | undefined;
        buybackPreview: { error?: string; sharesRetired?: number; newPrice?: number; valid?: boolean } | null;
        buybackError: string | null;
        isBuybackSubmitting: boolean;
        onExecuteBuyback: () => void;
        embedded?: boolean;
    }

    let {
        company,
        macro,
        formatCurrency,
        buybackAmount,
        onBuybackAmountChange,
        maxBuybackAmount,
        buybackPreview,
        buybackError,
        isBuybackSubmitting,
        onExecuteBuyback,
        embedded = false
    }: Props = $props();

    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const currencyScaleMode = $derived(isBitcoinStandard ? ('compact' as const) : ('usdFiat' as const));
    const sliderMax = $derived(maxBuybackAmount ?? Math.max(0, company.cash * 0.9));
</script>

{#if company?.status === 'active' && company?.sharePrice > 0}
    <div class={embedded ? 'border-t border-gray-700/60 py-4' : 'game-panel p-4'}>
        {#if embedded}
            <MetricTooltip text={TOOLTIP_BUYBACK}>
                {#snippet children()}
                    <h3 class="mb-3 cursor-help text-sm font-semibold">Stock buyback</h3>
                {/snippet}
            </MetricTooltip>
        {:else}
            <h3 class="mb-2 text-lg font-semibold">Stock buyback</h3>
        {/if}

        <div class="buyback-slider {embedded ? 'buyback-slider-embedded' : ''}">
            <CashAmountSlider
                id="buyback-amount"
                label="Amount to spend"
                cashBalance={company.cash}
                value={buybackAmount}
                onValueChange={onBuybackAmountChange}
                {formatCurrency}
                maxAmountOverride={maxBuybackAmount}
                scaleTooltipMode={currencyScaleMode}
            />
        </div>

        {#if embedded}
            <p class="mt-1 text-xs text-gray-500">
                0 to
                <CurrencyAmount
                    value={formatCurrency(sliderMax)}
                    scaleAmount={sliderMax}
                    scaleTooltipMode={currencyScaleMode}
                />
                (90% of cash) · min {MIN_SHARES_OUTSTANDING.toLocaleString()} shares remain after buyback
            </p>
        {/if}

        {#if buybackPreview?.error}
            <p class="mt-2 text-xs text-amber-400">{buybackPreview.error}</p>
        {/if}
        {#if buybackError}
            <p class="mt-2 text-xs text-red-400">{buybackError}</p>
        {/if}

        <button
            class="mt-3 rounded px-4 py-2 font-medium disabled:cursor-not-allowed disabled:opacity-50 {embedded
                ? 'bg-gray-700 text-gray-200 hover:bg-gray-600'
                : 'bg-amber-600 hover:bg-amber-700'}"
            disabled={isBuybackSubmitting || buybackAmount <= 0 || !buybackPreview?.valid || !!buybackPreview?.error}
            onclick={onExecuteBuyback}
        >
            {isBuybackSubmitting ? 'Executing...' : 'Execute buyback'}
        </button>

        {#if !embedded}
            <p class="mt-1 text-xs text-gray-500">
                Max:
                <CurrencyAmount
                    value={formatCurrency(company.cash)}
                    scaleAmount={company.cash}
                    scaleTooltipMode={currencyScaleMode}
                />. Min shares after buyback: {MIN_SHARES_OUTSTANDING.toLocaleString()}.
            </p>
        {/if}
    </div>
{/if}

<style>
    .buyback-slider-embedded :global(p.text-xs) {
        display: none;
    }
</style>
