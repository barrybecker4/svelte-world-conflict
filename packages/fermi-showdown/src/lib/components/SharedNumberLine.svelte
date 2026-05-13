<script lang="ts">
    import type { Player, Submission } from '$lib/game/types';
    import { describeFermiNumber, formatFermiNumber } from '$lib/game/formatNumber';
    import { valueToStep } from '$lib/client/logSliderMap';

    type RoundRow = { accuracy: number; calibration: number; total: number };

    let {
        axisMin,
        axisMax,
        truth,
        players,
        submissions,
        showTruth,
        unit = undefined,
        roundBreakdown = null,
        cumulativeScores = null
    }: {
        axisMin: number;
        axisMax: number;
        truth: number | null | undefined;
        players: Player[];
        submissions: Record<string, Submission | { submitted?: boolean } | undefined>;
        showTruth: boolean;
        /** Shown after formatted numbers (e.g. emails/day). */
        unit?: string;
        /** When set during reveal, scores and “why” copy render inside each player card. */
        roundBreakdown?: Record<string, RoundRow> | null;
        cumulativeScores?: Record<string, number> | null;
    } = $props();

    function withUnit(formatted: string): string {
        const u = unit?.trim();
        return u ? `${formatted} ${u}` : formatted;
    }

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

    const hasRevealScores = $derived(showTruth && roundBreakdown != null);

    const roundLeaderSlots = $derived.by(() => {
        if (!roundBreakdown) return new Set<number>();
        let best = -1;
        for (const p of playersWithSubs) {
            const t = roundBreakdown[String(p.slotIndex)]?.total;
            if (t != null && t > best) best = t;
        }
        if (best < 0) return new Set<number>();
        return new Set(playersWithSubs.filter((p) => roundBreakdown[String(p.slotIndex)]?.total === best).map((p) => p.slotIndex));
    });

    const revealHeadline = $derived.by(() => {
        if (!hasRevealScores || playersWithSubs.length === 0) return null;
        const leaders = playersWithSubs.filter((p) => roundLeaderSlots.has(p.slotIndex));
        if (leaders.length === 0) return null;
        const top = roundBreakdown![String(leaders[0].slotIndex)]?.total ?? 0;
        const names = leaders.map((p) => p.name).join(' · ');
        if (leaders.length === 1) {
            return `${names} leads this round at ${top} pts.`;
        }
        return `${names} tie for the round lead at ${top} pts.`;
    });

    /** When exactly two scored humans are shown, explain what separated them. */
    const pairEdgeNote = $derived.by(() => {
        if (!hasRevealScores || truth == null || !(truth > 0) || playersWithSubs.length !== 2 || !roundBreakdown) {
            return null;
        }
        const [a, b] = [...playersWithSubs].sort((x, y) => x.slotIndex - y.slotIndex);
        const ba = roundBreakdown[String(a.slotIndex)];
        const bb = roundBreakdown[String(b.slotIndex)];
        if (!ba || !bb) return null;
        if (ba.total === bb.total) {
            return `${a.name} and ${b.name} tie on round score — compare accuracy (dot vs. gold line) and calibration (gold line inside the band).`;
        }
        const winner = ba.total > bb.total ? a : b;
        const loser = ba.total > bb.total ? b : a;
        const wB = roundBreakdown[String(winner.slotIndex)]!;
        const lB = roundBreakdown[String(loser.slotIndex)]!;
        const accDiff = wB.accuracy - lB.accuracy;
        const calDiff = wB.calibration - lB.calibration;
        if (calDiff > 0 && lB.calibration === 0 && wB.calibration > 0) {
            return `${winner.name} pulls ahead on calibration — the answer falls inside their shaded range, not ${loser.name}'s.`;
        }
        if (calDiff > 0 && accDiff <= 0) {
            return `${winner.name} wins on calibration — both ranges may contain the answer, but a tighter band scores higher.`;
        }
        if (accDiff > 0 && calDiff <= 0) {
            return `${winner.name} wins on accuracy — their estimate dot sits closer to the gold answer line on this log scale.`;
        }
        return `${winner.name} leads on both accuracy and calibration this round.`;
    });

    function truthInsideRange(low: number, high: number, t: number | null | undefined): boolean {
        if (t == null || !Number.isFinite(t) || t <= 0) return false;
        return t >= low && t <= high;
    }
</script>

<div class="snl">
    <div class="explainer card-pad">
        {#if showTruth && truth != null && truth > 0}
            {#if hasRevealScores}
                <p>
                    <strong>Reveal.</strong>
                    Each card shows one player’s <strong>round score</strong> (accuracy + calibration). The
                    <strong>gold beam</strong> is the true answer on the same log scale — when it cuts through the tinted
                    band, that player earns calibration points (narrower bands score higher).
                </p>
            {:else}
                <p>
                    <strong>Reveal.</strong>
                    Each card is one player. The <em>tinted bar</em> is their <strong>uncertainty range</strong> (low–high on
                    the estimate slider). The colored <em>dot</em> is their <strong>estimate</strong>. The
                    <strong>vertical gold line</strong> on each bar marks the <strong>correct answer</strong> at that position
                    on the same log scale from the question minimum (left) to maximum (right).
                </p>
            {/if}
        {:else}
            <p>
                <strong>Discussion.</strong>
                Compare estimates before the answer is shown. Each card is one player: numbers plus a
                <strong>log-scale bar</strong> matching the estimate slider (min left, max right). The
                <em>tinted bar</em> is their <strong>90% uncertainty range</strong>; the colored <em>dot</em> is their
                <strong>estimate</strong>. The answer is still hidden.
            </p>
        {/if}
    </div>

    {#if playersWithSubs.length > 0}
        <div class="summaries">
            <h4 class="summaries-sub">Numbers at a glance</h4>
            <p class="summaries-scale-note">Same minimum and maximum as the estimate slider.</p>
            {#if revealHeadline}
                <p class="reveal-ribbon" role="status">{revealHeadline}</p>
            {/if}
            {#if pairEdgeNote}
                <p class="reveal-edge">{pairEdgeNote}</p>
            {/if}
            <ul class="summary-list">
                {#each playersWithSubs as p (p.slotIndex)}
                    {@const s = subFor(p.slotIndex)!}
                    {@const l = pct(s.low)}
                    {@const h = pct(s.high)}
                    {@const g = pct(s.guess)}
                    {@const brk = roundBreakdown?.[String(p.slotIndex)]}
                    {@const cum = cumulativeScores?.[String(p.slotIndex)]}
                    {@const tIn = showTruth && truth != null && truth > 0 ? truthInsideRange(s.low, s.high, truth) : false}
                    {@const isRoundTop = hasRevealScores && roundLeaderSlots.has(p.slotIndex)}
                    <li
                        class="summary-item"
                        class:summary-item--round-top={isRoundTop}
                        style:--accent={p.color}
                    >
                        <div class="summary-top">
                            <span class="summary-name">{p.name}</span>
                            {#if isRoundTop}
                                <span class="round-crown" title="Highest round score among estimates shown">Round top</span>
                            {/if}
                        </div>
                        {#if hasRevealScores && brk}
                            <div class="score-strip" aria-label="{p.name} scores this round">
                                <span class="score-pill" title="How close the dot is to the true answer on a log scale">
                                    <span class="score-pill-k">Accuracy</span>
                                    <span class="score-pill-v">{brk.accuracy}</span>
                                </span>
                                <span class="score-pill" title="Truth inside the band — narrower band scores higher">
                                    <span class="score-pill-k">Calibration</span>
                                    <span class="score-pill-v">{brk.calibration}</span>
                                </span>
                                <span class="score-pill score-pill--emph" title="Sum of accuracy and calibration this round">
                                    <span class="score-pill-k">Round</span>
                                    <span class="score-pill-v">{brk.total}</span>
                                </span>
                                {#if cum != null}
                                    <span class="score-pill" title="Running total including this round">
                                        <span class="score-pill-k">Total</span>
                                        <span class="score-pill-v">{cum}</span>
                                    </span>
                                {/if}
                            </div>
                            {#if showTruth && truth != null && truth > 0}
                                <p class="verdict">
                                    {#if tIn}
                                        <span class="verdict-yes">Answer hits your range</span>
                                        — gold line through the band → calibration on the board.
                                    {:else}
                                        <span class="verdict-no">Answer misses your range</span>
                                        — gold line sits outside the band → no calibration from the interval.
                                    {/if}
                                </p>
                            {/if}
                        {/if}
                        <span class="summary-line">
                            Estimate:
                            <strong title={describeFermiNumber(s.guess)}>{withUnit(formatFermiNumber(s.guess))}</strong>
                        </span>
                        <span class="summary-line">
                            Range (low–high):
                            <strong title={describeFermiNumber(s.low)}>{withUnit(formatFermiNumber(s.low))}</strong>
                            <span class="range-sep"> to </span>
                            <strong title={describeFermiNumber(s.high)}>{withUnit(formatFermiNumber(s.high))}</strong>
                        </span>
                        <div class="summary-chart" role="img" aria-label="{p.name} on log scale">
                            <div
                                class="lane-chart"
                                class:lane-chart--truth-in-range={showTruth && truth != null && truth > 0 && tIn}
                            >
                                <div class="lane-axis"></div>
                                {#if showTruth && truth != null && truth > 0}
                                    <div class="truth-glow" style:left="{pct(truth)}%" aria-hidden="true"></div>
                                    <div
                                        class="truth-mark"
                                        class:truth-mark--hot={showTruth}
                                        style:left="{pct(truth)}%"
                                        title="Answer: {describeFermiNumber(truth)}"
                                    >
                                        <span class="truth-cap" aria-hidden="true"></span>
                                    </div>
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
                                    title="{p.name} estimate: {describeFermiNumber(s.guess)}"
                                ></div>
                            </div>
                        </div>
                        {#if s.reasoning?.trim()}
                            <p class="summary-reasoning">{s.reasoning}</p>
                        {/if}
                    </li>
                {/each}
            </ul>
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
        max-width: min(60rem, 100%);
        margin: 0 auto 1.5rem;
        align-self: stretch;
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
        margin: 0 0 0.35rem;
        font-size: 0.72rem;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #a1a1aa;
    }

    .summaries-scale-note {
        margin: 0 0 0.65rem;
        font-size: 0.78rem;
        color: #a1a1aa;
    }

    .reveal-ribbon {
        margin: 0 0 0.4rem;
        padding: 0.45rem 0.65rem;
        font-size: 0.82rem;
        font-weight: 600;
        line-height: 1.35;
        color: #fef9c3;
        background: linear-gradient(105deg, rgba(113, 63, 18, 0.55), rgba(66, 32, 6, 0.65), rgba(113, 63, 18, 0.45));
        border: 1px solid rgba(250, 204, 21, 0.45);
        border-radius: 0.4rem;
        box-shadow:
            0 0 24px rgba(250, 204, 21, 0.12),
            inset 0 1px 0 rgba(255, 255, 255, 0.06);
    }

    .reveal-edge {
        margin: 0 0 0.65rem;
        font-size: 0.8rem;
        line-height: 1.45;
        color: #fde68a;
        opacity: 0.95;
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
        transition:
            box-shadow 0.35s ease,
            border-color 0.35s ease;
    }

    .summary-item--round-top {
        border-color: rgba(250, 204, 21, 0.55);
        box-shadow:
            0 0 0 1px rgba(250, 204, 21, 0.2),
            0 0 28px rgba(250, 204, 21, 0.14),
            inset 0 0 48px rgba(250, 204, 21, 0.05);
        animation: roundTopPulse 2.8s ease-in-out infinite;
    }

    .summary-top {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.35rem 0.75rem;
    }

    .round-crown {
        font-size: 0.62rem;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: #451a03;
        background: linear-gradient(90deg, #fde047, #facc15, #eab308);
        padding: 0.2rem 0.45rem;
        border-radius: 999px;
        box-shadow: 0 0 12px rgba(250, 204, 21, 0.45);
    }

    .score-strip {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        margin: 0.15rem 0 0.1rem;
    }

    .score-pill {
        display: inline-flex;
        align-items: baseline;
        gap: 0.35rem;
        padding: 0.2rem 0.45rem;
        border-radius: 0.35rem;
        background: #27272a;
        border: 1px solid #3f3f46;
        font-size: 0.72rem;
    }

    .score-pill--emph {
        border-color: rgba(250, 204, 21, 0.55);
        background: linear-gradient(145deg, rgba(66, 32, 6, 0.5), #27272a);
        box-shadow: 0 0 10px rgba(250, 204, 21, 0.12);
    }

    .score-pill-k {
        color: #a1a1aa;
        font-weight: 600;
        text-transform: uppercase;
        font-size: 0.62rem;
        letter-spacing: 0.04em;
    }

    .score-pill-v {
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: #fafafa;
    }

    .verdict {
        margin: 0.15rem 0 0;
        font-size: 0.78rem;
        line-height: 1.45;
        color: #d4d4d8;
    }

    .verdict-yes {
        color: #4ade80;
        font-weight: 700;
    }

    .verdict-no {
        color: #fb923c;
        font-weight: 700;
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

    .summary-chart {
        margin-top: 0.45rem;
    }

    .lane-chart {
        position: relative;
        height: 2.25rem;
        overflow: visible;
    }

    .lane-chart--truth-in-range {
        filter: drop-shadow(0 0 10px rgba(250, 204, 21, 0.22));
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

    .truth-glow {
        position: absolute;
        top: -18%;
        bottom: -18%;
        width: 1.75rem;
        margin-left: 0;
        z-index: 2;
        pointer-events: none;
        transform: translateX(-50%);
        transform-origin: center;
        background: radial-gradient(
            closest-side,
            rgba(250, 204, 21, 0.55) 0%,
            rgba(250, 204, 21, 0.12) 55%,
            transparent 72%
        );
        animation: truthGlow 2.2s ease-in-out infinite;
    }

    .truth-mark {
        position: absolute;
        top: 0;
        bottom: 0;
        width: 3px;
        margin-left: -1.5px;
        background: linear-gradient(180deg, #fef08a 0%, #facc15 35%, #eab308 100%);
        border-radius: 2px;
        z-index: 4;
        box-shadow:
            0 0 0 1px rgba(0, 0, 0, 0.45),
            0 0 14px rgba(250, 204, 21, 0.55);
    }

    .truth-mark--hot {
        top: -6px;
        bottom: -6px;
        width: 4px;
        margin-left: -2px;
        animation: truthBeam 2.4s ease-in-out infinite;
    }

    .truth-cap {
        position: absolute;
        left: 50%;
        top: -5px;
        width: 9px;
        height: 9px;
        margin-left: -4.5px;
        background: #fef9c3;
        border: 1px solid rgba(234, 179, 8, 0.9);
        transform: rotate(45deg);
        box-shadow: 0 0 10px rgba(250, 204, 21, 0.75);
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

    .summary-reasoning {
        margin: 0.35rem 0 0;
        padding-top: 0.45rem;
        border-top: 1px solid #3f3f46;
        font-size: 0.82rem;
        line-height: 1.45;
        color: #d4d4d8;
        white-space: pre-wrap;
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

    @keyframes truthGlow {
        0%,
        100% {
            opacity: 0.55;
            transform: translateX(-50%) scaleX(1);
        }
        50% {
            opacity: 1;
            transform: translateX(-50%) scaleX(1.08);
        }
    }

    @keyframes truthBeam {
        0%,
        100% {
            box-shadow:
                0 0 0 1px rgba(0, 0, 0, 0.45),
                0 0 12px rgba(250, 204, 21, 0.45);
        }
        50% {
            box-shadow:
                0 0 0 1px rgba(0, 0, 0, 0.45),
                0 0 26px rgba(250, 204, 21, 0.85),
                0 0 48px rgba(250, 204, 21, 0.35);
        }
    }

    @keyframes roundTopPulse {
        0%,
        100% {
            box-shadow:
                0 0 0 1px rgba(250, 204, 21, 0.2),
                0 0 22px rgba(250, 204, 21, 0.12),
                inset 0 0 48px rgba(250, 204, 21, 0.05);
        }
        50% {
            box-shadow:
                0 0 0 1px rgba(250, 204, 21, 0.35),
                0 0 36px rgba(250, 204, 21, 0.22),
                inset 0 0 56px rgba(250, 204, 21, 0.09);
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .truth-glow,
        .truth-mark--hot,
        .summary-item--round-top {
            animation: none !important;
        }

        .truth-glow {
            opacity: 0.45;
        }
    }
</style>
