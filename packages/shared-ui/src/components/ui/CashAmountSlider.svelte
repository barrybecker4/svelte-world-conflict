<script lang="ts">
    interface Props {
        id: string;
        label: string;
        cashBalance: number;
        value: number;
        onValueChange: (value: number) => void;
        formatCurrency: (amount: number | null | undefined) => string;
        /** Optional cap (e.g. for buyback: max amount that leaves min shares). Slider max = min(90% cash, maxAmountOverride). */
        maxAmountOverride?: number;
    }

    let { id, label, cashBalance, value, onValueChange, formatCurrency, maxAmountOverride }: Props = $props();

    const baseMax = $derived(Math.max(0, cashBalance * 0.9));
    const maxAmount = $derived(
        maxAmountOverride != null && maxAmountOverride >= 0
            ? Math.min(baseMax, maxAmountOverride)
            : baseMax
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
        <span class="text-sm font-medium tabular-nums">{formatCurrency(value)}</span>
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
    <p class="text-xs text-gray-500 mt-1">0 to {formatCurrency(maxAmount)}{maxAmountOverride != null && maxAmountOverride < baseMax ? ' (capped by min shares)' : ' (90% of cash)'}</p>
</div>

<style>
    .cash-slider {
        width: 100%;
        cursor: pointer;
    }
</style>
