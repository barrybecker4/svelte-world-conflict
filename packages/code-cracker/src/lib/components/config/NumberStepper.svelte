<script lang="ts">
    interface Props {
        label: string;
        min: number;
        max: number;
        value: number;
        testid?: string;
        rangeHint?: boolean;
        onValueChange?: (value: number) => void;
    }

    let {
        label,
        min,
        max,
        value = $bindable(),
        testid,
        rangeHint = true,
        onValueChange
    }: Props = $props();

    const atMin = $derived(value <= min);
    const atMax = $derived(value >= max);

    function dec() {
        if (value <= min) return;
        value = value - 1;
        onValueChange?.(value);
    }

    function inc() {
        if (value >= max) return;
        value = value + 1;
        onValueChange?.(value);
    }
</script>

<div class="stepper" data-testid={testid}>
    <div class="label-row">
        <span class="label" id={`${testid ?? 'stepper'}-label`}>{label}</span>
        {#if rangeHint}
            <span class="range">{min}–{max}</span>
        {/if}
    </div>
    <div class="controls" role="group" aria-labelledby={`${testid ?? 'stepper'}-label`}>
        <button
            type="button"
            class="btn"
            class:dimmed={atMin}
            onclick={dec}
            disabled={atMin}
            aria-label={`Decrease ${label}`}
        >
            −
        </button>
        <span class="value" aria-live="polite">{value}</span>
        <button
            type="button"
            class="btn"
            class:dimmed={atMax}
            onclick={inc}
            disabled={atMax}
            aria-label={`Increase ${label}`}
        >
            +
        </button>
    </div>
</div>

<style>
    .stepper {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }

    .label-row {
        display: flex;
        align-items: baseline;
        gap: 0.4rem;
        flex-wrap: wrap;
    }

    .label {
        font-size: 0.9rem;
        font-weight: 600;
        color: #e2e8f0;
    }

    .range {
        font-size: 0.8rem;
        color: #94a3b8;
    }

    .controls {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
    }

    .btn {
        width: 44px;
        height: 44px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid var(--cc-cfg-border, #232d48);
        border-radius: 0.5rem;
        background: rgb(11 16 32 / 0.6);
        color: #e2e8f0;
        font-size: 1.25rem;
        line-height: 1;
        cursor: pointer;
        touch-action: manipulation;
    }

    .btn:hover:not(:disabled) {
        border-color: var(--cc-cfg-accent, #2a5bd7);
    }

    .btn:focus-visible {
        outline: 2px solid var(--cc-cfg-focus, #93c5fd);
        outline-offset: 2px;
    }

    .btn:disabled,
    .btn.dimmed {
        opacity: 0.4;
        cursor: not-allowed;
    }

    .value {
        min-width: 2rem;
        text-align: center;
        font-weight: 600;
        color: #e2e8f0;
    }
</style>
