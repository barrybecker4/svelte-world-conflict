<script lang="ts">
    import type { Player, Submission } from '$lib/game/types';
    import { describeFermiNumber, formatFermiNumber } from '$lib/game/formatNumber';
    import { valueToStep } from '$lib/client/logSliderMap';

    let {
        axisMin,
        axisMax,
        truth,
        players,
        submissions,
        showTruth
    }: {
        axisMin: number;
        axisMax: number;
        truth: number | null | undefined;
        players: Player[];
        submissions: Record<string, Submission | { submitted?: boolean } | undefined>;
        showTruth: boolean;
    } = $props();

    function pct(v: number): number {
        return valueToStep(axisMin, axisMax, v) / 10;
    }

    function subFor(slot: number): Submission | undefined {
        const raw = submissions[String(slot)];
        if (raw && 'guess' in raw && typeof raw.guess === 'number') {
            return raw as Submission;
        }
        return undefined;
    }

    const named = $derived(players.filter((p) => p.name));
    const playersWithSubs = $derived(named.filter((p) => subFor(p.slotIndex)));
</script>

<div class="snl">
    <div class="explainer card-pad">
        {#if showTruth && truth != null && truth > 0}
            <p>
                <strong>Reveal.</strong>
                Each row is one player. The <em>tinted bar</em> is their <strong>uncertainty range</strong> (what
                they set as low–high on the estimate slider). The colored <em>dot</em> is their
                <strong>point estimate</strong>. The <strong>gold line</strong> is the
                <strong>true answer</strong>. The horizontal axis is a <strong>log scale</strong> from the
                question’s minimum (left) to maximum (right).
            </p>
        {:else}
            <p>
                <strong>Discussion.</strong>
                Compare estimates before the answer is shown. Each row is one player. The
                <em>tinted bar</em> is their <strong>90% uncertainty range</strong>; the colored <em>dot</em> is
                their <strong>point estimate</strong>. Positions use a <strong>log scale</strong> from min (left) to
                max (right), matching the estimate slider. The true value is still hidden.
            </p>
        {/if}
    </div>

    {#if playersWithSubs.length > 0}
        <div class="summaries">
            <h4 class="summaries-sub">Numbers at a glance</h4>
            <ul class="summary-list">
                {#each playersWithSubs as p (p.slotIndex)}
                    {@const s = subFor(p.slotIndex)!}
                    <li class="summary-item" style:--accent={p.color}>
                        <span class="summary-name">{p.name}</span>
                        <span class="summary-line">
                            Point estimate:
                            <strong title={describeFermiNumber(s.guess)}>{formatFermiNumber(s.guess)}</strong>
                        </span>
                        <span class="summary-line">
                            Range (low–high):
                            <strong title={describeFermiNumber(s.low)}>{formatFermiNumber(s.low)}</strong>
                            <span class="range-sep"> to </span>
                            <strong title={describeFermiNumber(s.high)}>{formatFermiNumber(s.high)}</strong>
                        </span>
                        {#if s.reasoning?.trim()}
                            <p class="summary-reasoning">{s.reasoning}</p>
                        {/if}
                    </li>
                {/each}
            </ul>
        </div>

        <p class="scale-caption">On the scale (same min–max as the estimate slider)</p>

        <div class="lanes" role="img" aria-label="Player estimates on a log scale">
            {#each playersWithSubs as p (p.slotIndex)}
                {@const s = subFor(p.slotIndex)!}
                {@const l = pct(s.low)}
                {@const h = pct(s.high)}
                {@const g = pct(s.guess)}
                <div class="lane">
                    <div class="lane-name" style:color={p.color}>{p.name}</div>
                    <div class="lane-chart">
                        <div class="lane-axis"></div>
                        {#if showTruth && truth != null && truth > 0}
                            <div
                                class="truth-mark"
                                style:left="{pct(truth)}%"
                                title="True answer: {describeFermiNumber(truth)}"
                            ></div>
                        {/if}
                        <div
                            class="band"
                            style:--c={p.color}
                            style:left="{l}%"
                            style:width="{Math.max(h - l, 0.35)}%"
                            title="{p.name} range {describeFermiNumber(s.low)} to {describeFermiNumber(s.high)}"
                        ></div>
                        <div
                            class="dot"
                            style:--c={p.color}
                            style:left="{g}%"
                            title="{p.name} point estimate: {describeFermiNumber(s.guess)}"
                        ></div>
                    </div>
                </div>
            {/each}
        </div>
    {:else}
        <p class="empty">No estimates to show yet.</p>
    {/if}

    <div class="ticks" aria-hidden="true">
        <div class="tick-block">
            <span class="tick-label">Scale minimum</span>
            <span class="tick-value" title={describeFermiNumber(axisMin)}>{formatFermiNumber(axisMin)}</span>
        </div>
        <div class="tick-block tick-block-end">
            <span class="tick-label">Scale maximum</span>
            <span class="tick-value" title={describeFermiNumber(axisMax)}>{formatFermiNumber(axisMax)}</span>
        </div>
    </div>
</div>

<style>
    .snl {
        width: 100%;
        max-width: 40rem;
        margin: 0 auto 1.5rem;
    }

    .card-pad {
        margin-bottom: 1rem;
    }

    .explainer {
        font-size: 0.88rem;
        line-height: 1.45;
        color: #d4d4d8;
        background: #1c1c1f;
        border: 1px solid #3f3f46;
        border-radius: 0.5rem;
        padding: 0.75rem 1rem;
        margin-top: 0;
    }

    .explainer p {
        margin: 0;
    }

    .summaries {
        margin-bottom: 1rem;
    }

    .summaries-sub {
        margin: 0 0 0.5rem;
        font-size: 0.72rem;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #a1a1aa;
    }

    .summary-list {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
    }

    .summary-item {
        padding: 0.55rem 0.75rem;
        background: #18181b;
        border-radius: 0 0.375rem 0.375rem 0;
        border: 1px solid #3f3f46;
        border-left: 4px solid var(--accent, #71717a);
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
        font-size: 0.85rem;
        color: #e4e4e7;
    }

    .summary-name {
        font-weight: 700;
        color: var(--accent, #fafafa);
    }

    .summary-line {
        color: #a1a1aa;
    }

    .summary-line strong {
        color: #fafafa;
        font-weight: 600;
    }

    .range-sep {
        color: #71717a;
        font-weight: 400;
    }

    .summary-reasoning {
        margin: 0.35rem 0 0;
        padding-top: 0.45rem;
        border-top: 1px solid #3f3f46;
        font-size: 0.82rem;
        line-height: 1.45;
        color: #d4d4d8;
        white-space: pre-wrap;
    }

    .scale-caption {
        font-size: 0.8rem;
        color: #a1a1aa;
        margin: 0 0 0.5rem;
    }

    .lanes {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        margin-bottom: 1rem;
    }

    .lane {
        display: grid;
        grid-template-columns: minmax(5rem, 28%) 1fr;
        gap: 0.75rem;
        align-items: center;
    }

    .lane-name {
        font-size: 0.85rem;
        font-weight: 700;
        line-height: 1.2;
        word-break: break-word;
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

    .band {
        position: absolute;
        top: 50%;
        height: 12px;
        margin-top: -6px;
        background: color-mix(in srgb, var(--c) 42%, transparent);
        border-radius: 4px;
        z-index: 1;
        min-width: 4px;
    }

    .dot {
        position: absolute;
        top: 50%;
        width: 13px;
        height: 13px;
        margin: -6.5px 0 0 -6.5px;
        border-radius: 999px;
        background: var(--c);
        border: 2px solid #18181b;
        z-index: 2;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
    }

    .ticks {
        display: flex;
        flex-direction: row;
        justify-content: space-between;
        align-items: flex-start;
        gap: 1.5rem;
        padding: 0 0.15rem;
        margin-top: 0.25rem;
    }

    .tick-block {
        display: flex;
        flex-direction: column;
        gap: 0.15rem;
        min-width: 0;
    }

    .tick-block-end {
        text-align: right;
        align-items: flex-end;
    }

    .tick-label {
        font-size: 0.68rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #71717a;
    }

    .tick-value {
        font-size: 0.88rem;
        font-variant-numeric: tabular-nums;
        color: #e4e4e7;
        font-weight: 500;
    }

    .empty {
        color: #a1a1aa;
        font-size: 0.9rem;
        margin: 0.5rem 0 1rem;
    }
</style>
