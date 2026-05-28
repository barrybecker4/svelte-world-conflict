<script lang="ts">
    import type { CurrencyScaleTooltipMode } from '../../utils/currencyScaleTooltip';
    import CashAmountSlider from './CashAmountSlider.svelte';

    interface Props {
        id?: string;
        label?: string;
        cashBalance?: number;
        initialValue?: number;
        maxAmountOverride?: number;
        extendMaxTo?: number;
        enableScaleTooltip?: boolean;
        scaleTooltipMode?: CurrencyScaleTooltipMode;
    }

    let {
        id = 'cash-slider-demo',
        label = 'Investment amount',
        cashBalance = 10_000_000,
        initialValue = 2_500_000,
        maxAmountOverride,
        extendMaxTo,
        enableScaleTooltip = true,
        scaleTooltipMode = 'usdFiat'
    }: Props = $props();

    let value = $state(initialValue);

    const formatCurrency = (amount: number | null | undefined) => {
        const n = amount ?? 0;
        if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
        if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
        return `$${n.toFixed(0)}`;
    };
</script>

<div class="demo">
    <CashAmountSlider
        {id}
        {label}
        {cashBalance}
        {value}
        onValueChange={(v) => (value = v)}
        {formatCurrency}
        {maxAmountOverride}
        {extendMaxTo}
        {enableScaleTooltip}
        {scaleTooltipMode}
    />
</div>

<style>
    .demo {
        max-width: 28rem;
        color: #e5e7eb;
    }
</style>
