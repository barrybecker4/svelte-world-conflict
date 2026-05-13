<script lang="ts">
    import { describeFermiNumber } from '$lib/game/formatNumber';
    import { valueToStep } from '$lib/client/logSliderMap';

    let {
        axisMin,
        axisMax,
        truth
    }: {
        axisMin: number;
        axisMax: number;
        truth: number;
    } = $props();

    function pct(v: number): number {
        return valueToStep(axisMin, axisMax, v) / 10;
    }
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
            title="Answer: {describeFermiNumber(truth)}"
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
        box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35);
    }

    .ttl-caption {
        margin: 0;
        font-size: 0.78rem;
        line-height: 1.45;
        color: #a1a1aa;
    }
</style>
