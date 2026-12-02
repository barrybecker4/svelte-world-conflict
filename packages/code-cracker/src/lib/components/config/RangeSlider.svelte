<script lang="ts">
    interface Props {
        label: string;
        min: number;
        max: number;
        value: number;
        formatValue?: (n: number) => string;
        testid?: string;
    }

    let {
        label,
        min,
        max,
        value = $bindable(),
        formatValue = (n: number) => String(n),
        testid
    }: Props = $props();

    const labelId = $derived(`${testid ?? 'range'}-label`);
</script>

<div class="slider">
    <div class="row">
        <label class="label" id={labelId} for={testid ?? undefined}>{label}</label>
        <span class="value" aria-live="polite">{formatValue(value)}</span>
    </div>
    <input
        type="range"
        {min}
        {max}
        bind:value
        aria-labelledby={labelId}
        data-testid={testid}
        id={testid}
    />
</div>

<style>
    .slider {
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
    }

    .row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
    }

    .label {
        font-size: 0.9rem;
        font-weight: 600;
        color: #e2e8f0;
    }

    .value {
        font-size: 0.9rem;
        font-weight: 600;
        color: #cbd5e1;
        min-width: 2.5rem;
        text-align: right;
    }

    input[type='range'] {
        width: 100%;
        height: 44px;
        margin: 0;
        accent-color: var(--cc-cfg-accent, #2a5bd7);
        cursor: pointer;
        touch-action: manipulation;
    }

    input[type='range']:focus-visible {
        outline: 2px solid var(--cc-cfg-focus, #93c5fd);
        outline-offset: 2px;
    }
</style>
