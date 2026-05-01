<script lang="ts">
    import { CurrencyAmount, MetricTooltip } from 'shared-ui';
    import type { CurrencyScaleTooltipMode } from 'shared-ui/utils/currencyScaleTooltip';

    interface Props {
        id: string;
        label: string;
        value: number;
        amount: string;
        /** Raw dollar/BTC amount matching `amount` for K/M/B/Qa… native tooltip. */
        scaleAmount?: number;
        scaleTooltipMode?: CurrencyScaleTooltipMode;
        onChange: (newValue: number) => void;
        onInput?: () => void;
        /** Recommended [min, max] range for this allocation (e.g. industry-specific optimal) */
        recommendedRange?: [number, number];
        /** Optional tooltip text (supports multiple paragraphs with \n\n) */
        tooltip?: string;
        /** Label and range on one row (slider grows to the right of the title). */
        inlineSlider?: boolean;
    }

    let {
        id,
        label,
        value: propValue,
        amount,
        scaleAmount = undefined,
        scaleTooltipMode = 'usdFiat',
        onChange,
        onInput,
        recommendedRange,
        tooltip,
        inlineSlider = false
    }: Props = $props();

    const effectiveRange = $derived(recommendedRange);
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
    {#if inlineSlider}
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span class="flex items-baseline gap-2 flex-wrap min-w-0 shrink-0">
                <label for={id} class="text-xs font-medium">{label}: {sliderValue.toFixed(1)}%</label>
                {#if tooltip}
                    <MetricTooltip text={tooltip} />
                {/if}
                {#if effectiveRange}
                    {@const [rangeMin, rangeMax] = effectiveRange}
                    <span class="text-xs text-gray-500 whitespace-nowrap">
                        Recommended for your industry: {rangeMin}-{rangeMax}%
                    </span>
                {/if}
            </span>
            <div class="flex-1 min-w-[10rem] basis-[12rem] grow">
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
            <span class="text-xs text-gray-400 shrink-0">
                <CurrencyAmount
                    value={displayAmount}
                    scaleAmount={scaleAmount}
                    scaleTooltipMode={scaleTooltipMode}
                />
            </span>
        </div>
    {:else}
        <div class="flex justify-between items-baseline gap-2 mb-1 flex-wrap">
            <span class="text-xs text-gray-400 shrink-0 order-2">
                <CurrencyAmount
                    value={displayAmount}
                    scaleAmount={scaleAmount}
                    scaleTooltipMode={scaleTooltipMode}
                />
            </span>
            <span class="flex items-baseline gap-2 flex-wrap order-1 min-w-0">
                <label for={id} class="text-xs font-medium">{label}: {sliderValue.toFixed(1)}%</label>
                {#if tooltip}
                    <MetricTooltip text={tooltip} />
                {/if}
                {#if effectiveRange}
                    {@const [rangeMin, rangeMax] = effectiveRange}
                    <span class="text-xs text-gray-500 whitespace-nowrap">
                        Recommended for your industry: {rangeMin}-{rangeMax}%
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
    {/if}
</div>
