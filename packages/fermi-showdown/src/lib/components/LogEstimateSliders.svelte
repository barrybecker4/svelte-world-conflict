<script lang="ts">
    import { describeFermiNumber, formatFermiNumber } from '$lib/game/formatNumber';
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

    let expanded: 'guess' | 'low' | 'high' | null = $state(null);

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

    function toggleExpand(which: 'guess' | 'low' | 'high') {
        if (disabled) return;
        expanded = expanded === which ? null : which;
    }
</script>

<div class="wrap" class:disabled>
    <p class="tap-hint" aria-hidden="true">Tap a number to see what it means in words.</p>
    <label class="row">
        <span class="row-label">Point estimate</span>
        <input
            type="range"
            min="0"
            max="1000"
            value={valueToStep(axisMin, axisMax, guess)}
            {disabled}
            oninput={(e) => syncGuessFromStep(Number((e.target as HTMLInputElement).value))}
        />
        <span class="value-cell">
            <button
                type="button"
                class="num-readout"
                title={describeFermiNumber(guess)}
                aria-expanded={expanded === 'guess'}
                aria-label="Spelled-out amount for point estimate"
                onclick={() => toggleExpand('guess')}
            >{formatFermiNumber(guess)}</button>
            {#if expanded === 'guess'}
                <span class="full-desc">{describeFermiNumber(guess)}</span>
            {/if}
        </span>
    </label>
    <label class="row">
        <span class="row-label">Low (90%)</span>
        <input
            type="range"
            min="0"
            max="1000"
            value={valueToStep(axisMin, axisMax, low)}
            {disabled}
            oninput={(e) => syncLowFromStep(Number((e.target as HTMLInputElement).value))}
        />
        <span class="value-cell">
            <button
                type="button"
                class="num-readout"
                title={describeFermiNumber(low)}
                aria-expanded={expanded === 'low'}
                aria-label="Spelled-out amount for low estimate"
                onclick={() => toggleExpand('low')}
            >{formatFermiNumber(low)}</button>
            {#if expanded === 'low'}
                <span class="full-desc">{describeFermiNumber(low)}</span>
            {/if}
        </span>
    </label>
    <label class="row">
        <span class="row-label">High (90%)</span>
        <input
            type="range"
            min="0"
            max="1000"
            value={valueToStep(axisMin, axisMax, high)}
            {disabled}
            oninput={(e) => syncHighFromStep(Number((e.target as HTMLInputElement).value))}
        />
        <span class="value-cell">
            <button
                type="button"
                class="num-readout"
                title={describeFermiNumber(high)}
                aria-expanded={expanded === 'high'}
                aria-label="Spelled-out amount for high estimate"
                onclick={() => toggleExpand('high')}
            >{formatFermiNumber(high)}</button>
            {#if expanded === 'high'}
                <span class="full-desc">{describeFermiNumber(high)}</span>
            {/if}
        </span>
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
    .tap-hint {
        margin: 0;
        font-size: 0.7rem;
        color: #71717a;
    }
    .value-cell {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 0.25rem;
        min-width: 0;
    }
    .full-desc {
        font-size: 0.68rem;
        line-height: 1.35;
        color: #a1a1aa;
        text-align: right;
        max-width: 11rem;
    }
    .num-readout {
        margin: 0;
        padding: 0;
        border: none;
        background: none;
        font: inherit;
        text-align: right;
        font-variant-numeric: tabular-nums;
        color: #a5f3fc;
        cursor: pointer;
        text-decoration: underline dotted;
        text-underline-offset: 2px;
    }
    .wrap.disabled .num-readout {
        cursor: default;
        text-decoration: none;
    }
    .row {
        display: grid;
        grid-template-columns: 7rem 1fr 5rem;
        gap: 0.5rem;
        align-items: start;
        font-size: 0.875rem;
    }
    .row-label {
        color: #d4d4d8;
        padding-top: 0.2rem;
    }
    input[type='range'] {
        width: 100%;
    }
</style>
