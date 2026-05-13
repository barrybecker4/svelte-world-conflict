<script lang="ts">
    import { describeFermiNumber, formatFermiNumber } from '$lib/game/formatNumber';
    import { valueToStep } from '$lib/client/logSliderMap';

    let {
        axisMin,
        axisMax,
        truth,
        unit = undefined
    }: {
        axisMin: number;
        axisMax: number;
        truth: number;
        unit?: string;
    } = $props();

    function pct(v: number): number {
        return valueToStep(axisMin, axisMax, v) / 10;
    }

    function withUnit(formatted: string): string {
        const u = unit?.trim();
        return u ? `${formatted} ${u}` : formatted;
    }

    const truthTip = $derived(
        `Answer (true value): ${withUnit(formatFermiNumber(truth))} — ${describeFermiNumber(truth)}`
    );
</script>

<div
    class="ttl-root"
    role="img"
    aria-label="Answer on the same log scale as the player bars: {describeFermiNumber(truth)}"
>
    <div class="lane-chart">
        <div class="lane-axis"></div>
        <div
            class="truth-mark"
            style:left="{pct(truth)}%"
            aria-hidden="true"
        ></div>
        <div
            class="truth-hit"
            style:left="{pct(truth)}%"
            title={truthTip}
            aria-label={truthTip}
        ></div>
    </div>
</div>
<p class="ttl-caption">
    Same minimum-to-maximum scale as the player cards above. The vertical gold line marks this answer.
</p>

<style>
    .ttl-root {
        margin: 0.5rem 0 0.35rem;
    }

    .lane-chart {
        position: relative;
        height: 2.25rem;
        overflow: visible;
    }

    .lane-axis {
        position: absolute;
        left: 0;
        right: 0;
        top: 50%;
        height: 4px;
        margin-top: -2px;
        background: #3f3f46;
        border-radius: 2px;
    }

    .truth-mark {
        position: absolute;
        top: 0;
        bottom: 0;
        width: 3px;
        margin-left: -1.5px;
        background: #facc15;
        border-radius: 1px;
        z-index: 3;
        pointer-events: none;
        box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35);
    }

    .truth-hit {
        position: absolute;
        top: -10px;
        bottom: -10px;
        width: 28px;
        margin-left: -14px;
        z-index: 4;
        cursor: help;
        background: transparent;
    }

    .ttl-caption {
        margin: 0;
        font-size: 0.78rem;
        line-height: 1.45;
        color: #a1a1aa;
    }
</style>
