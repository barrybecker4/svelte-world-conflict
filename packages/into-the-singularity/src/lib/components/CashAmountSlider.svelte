<script lang="ts">
    interface Props {
        id: string;
        label: string;
        cashBalance: number;
        value: number;
        onValueChange: (value: number) => void;
        formatCurrency: (amount: number | null | undefined) => string;
    }

    let { id, label, cashBalance, value, onValueChange, formatCurrency }: Props = $props();

    const maxAmount = $derived(Math.max(0, cashBalance * 0.9));
    const step = $derived(Math.max(1, maxAmount / 1000));

    function handleInput(e: Event) {
        const target = e.target as HTMLInputElement;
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
    <p class="text-xs text-gray-500 mt-1">0 to {formatCurrency(maxAmount)} (90% of cash)</p>
</div>

<style>
    .cash-slider {
        width: 100%;
        cursor: pointer;
    }
</style>
