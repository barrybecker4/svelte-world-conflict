<script lang="ts">
    import ExplainTip from './ExplainTip.svelte';

    interface Props {
        label: string;
        min: number;
        max: number;
        step?: number;
        value: number;
        tip?: string;
        formatValue?: (n: number) => string;
        testid?: string;
    }

    let {
        label,
        min,
        max,
        step = 1,
        value = $bindable(),
        tip,
        formatValue = (n: number) => String(n),
        testid = 'range-control'
    }: Props = $props();

    const labelId = $derived(`${testid}-label`);
</script>

<div class="slider" data-testid="{testid}-wrap">
    <div class="row">
        <div class="label-row">
            <label class="label" id={labelId} for={testid}>{label}</label>
            {#if tip}
                <ExplainTip text={tip} testid="{testid}-tip" />
            {/if}
        </div>
        <span class="value" aria-live="polite">{formatValue(value)}</span>
    </div>
    <input type="range" {min} {max} {step} bind:value aria-labelledby={labelId} data-testid={testid} id={testid} />
</div>

<style>
    .slider {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }

    .row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
    }

    .label-row {
        display: inline-flex;
        align-items: center;
        gap: 0.15rem;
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
        accent-color: var(--game-accent-500);
        cursor: pointer;
        touch-action: manipulation;
    }

    input[type='range']:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
</style>
