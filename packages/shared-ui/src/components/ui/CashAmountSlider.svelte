<script lang="ts">
    import type { CurrencyScaleTooltipMode } from '../../utils/currencyScaleTooltip';
    import CurrencyAmount from './CurrencyAmount.svelte';

    interface Props {
        id: string;
        label: string;
        cashBalance: number;
        value: number;
        onValueChange: (value: number) => void;
        formatCurrency: (amount: number | null | undefined) => string;
        /** Optional cap (e.g. for buyback: max amount that leaves min shares). Slider max = min(extendedMax, maxAmountOverride). */
        maxAmountOverride?: number;
        /** When set, slider max is max(90% cash, extendMaxTo). Use when headline total can exceed cash (e.g. stock-funded acquisition). */
        extendMaxTo?: number;
        /** Native tooltip for K/M/B/Qa/… on the current and max labels. */
        enableScaleTooltip?: boolean;
        scaleTooltipMode?: CurrencyScaleTooltipMode;
    }

    let {
        id,
        label,
        cashBalance,
        value,
        onValueChange,
        formatCurrency,
        maxAmountOverride,
        extendMaxTo,
        enableScaleTooltip = true,
        scaleTooltipMode = 'usdFiat'
    }: Props = $props();

    const baseMax = $derived(Math.max(0, cashBalance * 0.9));
    const extendedMax = $derived(
        extendMaxTo != null && extendMaxTo >= 0 ? Math.max(baseMax, extendMaxTo) : baseMax
    );
    const maxAmount = $derived(
        maxAmountOverride != null && maxAmountOverride >= 0
            ? Math.min(extendedMax, maxAmountOverride)
            : extendedMax
    );
    const step = $derived(Math.max(1, maxAmount / 1000));

    function handleInput(event: Event) {
        const target = event.target as HTMLInputElement;
        const newValue = parseFloat(target.value);
        onValueChange(Math.min(newValue, maxAmount));
    }
</script>

<div>
    <div class="flex justify-between mb-2">
        <label for={id} class="text-sm">{label}</label>
        {#if enableScaleTooltip}
            <span class="text-sm font-medium tabular-nums">
                <CurrencyAmount
                    value={formatCurrency(value)}
                    scaleAmount={value}
                    scaleTooltipMode={scaleTooltipMode}
                />
            </span>
        {:else}
            <span class="text-sm font-medium tabular-nums">{formatCurrency(value)}</span>
        {/if}
    </div>
    <input
        {id}
        type="range"
        min="0"
        max={maxAmount}
        step={step}
        value={value}
        oninput={handleInput}
        class="cash-slider"
    />
    <p class="text-xs text-gray-500 mt-1">
        0 to {#if enableScaleTooltip}
            <CurrencyAmount
                value={formatCurrency(maxAmount)}
                scaleAmount={maxAmount}
                scaleTooltipMode={scaleTooltipMode}
            />
        {:else}
            {formatCurrency(maxAmount)}
        {/if}{maxAmountOverride != null && maxAmountOverride < baseMax
            ? ' (capped by min shares)'
            : extendMaxTo != null && extendMaxTo > 0 && extendedMax > baseMax
              ? ' (headline total can exceed cash on hand when using stock)'
              : ' (90% of cash)'}
    </p>
</div>

<style>
    .cash-slider {
        width: 100%;
        cursor: pointer;
    }
</style>
