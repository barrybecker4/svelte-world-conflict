<script lang="ts">
    import { formatFermiNumber } from '$lib/game/formatNumber';
    import { stepToValue, valueToStep } from '$lib/client/logSliderMap';

    let {
        axisMin,
        axisMax,
        guess = $bindable(1),
        low = $bindable(1),
        high = $bindable(10),
        disabled = false
    }: {
        axisMin: number;
        axisMax: number;
        guess: number;
        low: number;
        high: number;
        disabled?: boolean;
    } = $props();

    function syncGuessFromStep(s: number) {
        let g = stepToValue(axisMin, axisMax, s);
        let lo = low;
        let hi = high;
        if (g < lo) lo = g;
        if (g > hi) hi = g;
        guess = Math.max(lo, Math.min(hi, g));
        low = lo;
        high = hi;
    }

    function syncLowFromStep(s: number) {
        let lo = stepToValue(axisMin, axisMax, s);
        lo = Math.min(lo, high);
        let hi = high;
        let g = guess;
        if (g < lo) g = lo;
        if (g > hi) hi = g;
        low = lo;
        guess = g;
        high = hi;
    }

    function syncHighFromStep(s: number) {
        let hi = stepToValue(axisMin, axisMax, s);
        hi = Math.max(hi, low);
        let lo = low;
        let g = guess;
        if (g > hi) g = hi;
        if (g < lo) lo = g;
        high = hi;
        guess = g;
        low = lo;
    }
</script>

<div class="wrap" class:disabled>
    <label class="row">
        <span>Point estimate</span>
        <input
            type="range"
            min="0"
            max="1000"
            value={valueToStep(axisMin, axisMax, guess)}
            {disabled}
            oninput={(e) => syncGuessFromStep(Number((e.target as HTMLInputElement).value))}
        />
        <output>{formatFermiNumber(guess)}</output>
    </label>
    <label class="row">
        <span>Low (90%)</span>
        <input
            type="range"
            min="0"
            max="1000"
            value={valueToStep(axisMin, axisMax, low)}
            {disabled}
            oninput={(e) => syncLowFromStep(Number((e.target as HTMLInputElement).value))}
        />
        <output>{formatFermiNumber(low)}</output>
    </label>
    <label class="row">
        <span>High (90%)</span>
        <input
            type="range"
            min="0"
            max="1000"
            value={valueToStep(axisMin, axisMax, high)}
            {disabled}
            oninput={(e) => syncHighFromStep(Number((e.target as HTMLInputElement).value))}
        />
        <output>{formatFermiNumber(high)}</output>
    </label>
</div>

<style>
    .wrap {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        width: 100%;
        max-width: 32rem;
    }
    .wrap.disabled {
        opacity: 0.55;
        pointer-events: none;
    }
    .row {
        display: grid;
        grid-template-columns: 7rem 1fr 5rem;
        gap: 0.5rem;
        align-items: center;
        font-size: 0.875rem;
    }
    .row span {
        color: #d4d4d8;
    }
    output {
        text-align: right;
        font-variant-numeric: tabular-nums;
        color: #a5f3fc;
    }
    input[type='range'] {
        width: 100%;
    }
</style>
