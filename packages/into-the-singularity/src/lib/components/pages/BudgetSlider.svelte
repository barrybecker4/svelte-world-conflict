<script lang="ts">
    import CurrencyAmount from '$lib/components/CurrencyAmount.svelte';
    import MetricTooltip from '$lib/components/MetricTooltip.svelte';

    interface Props {
        id: string;
        label: string;
        value: number;
        amount: string;
        onChange: (newValue: number) => void;
        onInput?: () => void;
        /** Recommended [min, max] range for this allocation (e.g. industry-specific optimal) */
        recommendedRange?: [number, number];
        /** Recommended max only (e.g. lobbying - values 0 to max are safe) */
        recommendedMax?: number;
        /** Optional tooltip text (supports multiple paragraphs with \n\n) */
        tooltip?: string;
    }

    let { id, label, value: propValue, amount, onChange, onInput, recommendedRange, recommendedMax, tooltip }: Props = $props();

    const effectiveRange = $derived(
        recommendedRange ?? (recommendedMax != null ? [0, recommendedMax] : undefined)
    );
    const displayAmount = $derived(amount);
    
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
    <div class="flex justify-between items-baseline gap-2 mb-2 flex-wrap">
        <span class="text-sm text-gray-400 shrink-0 order-2"><CurrencyAmount value={displayAmount} /></span>
        <span class="flex items-baseline gap-2 flex-wrap order-1 min-w-0">
            <label for={id} class="text-sm font-medium">{label}: {sliderValue.toFixed(1)}%</label>
            {#if tooltip}
                <MetricTooltip text={tooltip} />
            {/if}
            {#if effectiveRange}
                {@const [rangeMin, rangeMax] = effectiveRange}
                <span class="text-xs text-gray-500 whitespace-nowrap">
                    {#if recommendedMax != null && recommendedRange == null}
                        Recommended max: {rangeMax}%
                    {/if}
                    {#if recommendedRange != null}
                        Recommended for your industry: {rangeMin}-{rangeMax}%
                    {/if}
                </span>
            {/if}
        </span>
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
    {#if effectiveRange}
        {@const [rangeMin, rangeMax] = effectiveRange}
        <div
            class="h-1 w-full rounded mt-1"
            role="presentation"
            style="background: linear-gradient(to right,
                transparent 0%,
                transparent {rangeMin}%,
                rgba(34, 197, 94, 0.35) {rangeMin}%,
                rgba(34, 197, 94, 0.35) {rangeMax}%,
                transparent {rangeMax}%,
                transparent 100%);"
        ></div>
    {/if}
</div>
