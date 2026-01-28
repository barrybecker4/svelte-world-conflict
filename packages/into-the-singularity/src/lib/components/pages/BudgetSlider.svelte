<script lang="ts">
    import CurrencyAmount from '$lib/components/CurrencyAmount.svelte';

    interface Props {
        id: string;
        label: string;
        value: number;
        amount: string;
        onChange: (newValue: number) => void;
        onInput?: () => void;
    }

    let { id, label, value: propValue, amount, onChange, onInput }: Props = $props();
    
    // Local state for the slider input - initialize with prop value
    // Don't capture `propValue` at initialization time (Svelte 5 runes warning).
    // We sync the initial value in the $effect below.
    let sliderValue = $state(0);
    let isInitialized = $state(false);
    
    // Sync with prop value when it changes externally (e.g., normalization)
    // Only sync if the change is significant to avoid interfering with user input
    $effect(() => {
        const currentValue = propValue;
        if (!isInitialized) {
            // First initialization
            sliderValue = currentValue;
            isInitialized = true;
        } else if (Math.abs(sliderValue - currentValue) > 0.01) {
            // Prop changed externally (e.g., normalization), sync it
            sliderValue = currentValue;
        }
    });
    
    function handleInput(e: Event) {
        const target = e.target as HTMLInputElement;
        const newValue = parseFloat(target.value);
        sliderValue = newValue;
        onChange(newValue);
        onInput?.();
    }
</script>

<div>
    <div class="flex justify-between mb-2">
        <label for={id} class="text-sm font-medium">{label}: {sliderValue.toFixed(1)}%</label>
        <span class="text-sm text-gray-400"><CurrencyAmount value={amount} /></span>
    </div>
    <input
        {id}
        type="range"
        min="0"
        max="100"
        step="0.1"
        value={sliderValue}
        oninput={handleInput}
        class="w-full"
    />
</div>
