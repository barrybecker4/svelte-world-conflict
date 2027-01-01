<script lang="ts">
    import { pluralize } from 'shared-ui';
    import type { Player, Submission } from '#lib/game/types.js';
    import { describeFermiNumber, formatFermiNumber } from '#lib/game/formatNumber.js';
    import { valueToStep } from '#lib/client/logSliderMap.js';
    import { rangeVerdictText } from '#lib/client/fermi/rangeVerdictText.js';
    import { compareRoundScores, pickRoundLeaderSlot } from '#lib/game/scoring.js';
    import { INTERVAL_ALPHA, INTERVAL_LOSS_SCALE, INTERVAL_MAX } from '#lib/game/scoringSpec.js';

    type RoundRow = {
        accuracy: number;
        calibration: number;
        intervalWinklerLoss: number | null;
        total: number;
    };

    let {
        axisMin,
        axisMax,
        truth,
        players,
        submissions,
        showTruth,
        unit = undefined,
        roundBreakdown = null,
        cumulativeScores = null,
        mySlotIndex = null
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
        mySlotIndex?: number | null;
    } = $props();

    function withUnit(formatted: string): string {
        const u = unit?.trim();
        return u ? `${formatted} ${u}` : formatted;
    }

    function answerTooltipValue(t: number): string {
        return `Answer (true value): ${withUnit(formatFermiNumber(t))} — ${describeFermiNumber(t)}`;
    }

    function bandIntervalTooltip(name: string, low: number, high: number): string {
        return `${name} — 90% confidence range: ${withUnit(formatFermiNumber(low))} to ${withUnit(formatFermiNumber(high))}`;
    }

    function guessDotTooltip(name: string, guess: number): string {
        return `${name} — estimate: ${withUnit(formatFermiNumber(guess))}`;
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

    const named = $derived(players.filter(p => p.name));
    const playersWithSubs = $derived(named.filter(p => subFor(p.slotIndex)));

    const hasRevealScores = $derived(showTruth && roundBreakdown != null);

    /** During reveal with scores: highest round total first; otherwise slot order. */
    const summaryPlayers = $derived.by(() => {
        const list = playersWithSubs;
        if (!hasRevealScores || roundBreakdown == null) return list;
        return [...list].sort((a, b) => {
            const ra = roundBreakdown[String(a.slotIndex)];
            const rb = roundBreakdown[String(b.slotIndex)];
            if (!ra || !rb) return a.slotIndex - b.slotIndex;
            const cmp = compareRoundScores(rb, ra);
            if (cmp !== 0) return cmp;
            return a.slotIndex - b.slotIndex;
        });
    });

    const roundLeaderSlot = $derived.by(() => {
        if (!roundBreakdown) return null;
        const entries = playersWithSubs
            .map(p => {
                const row = roundBreakdown[String(p.slotIndex)];
                return row ? { slotIndex: p.slotIndex, row } : null;
            })
            .filter((e): e is { slotIndex: number; row: NonNullable<typeof e>['row'] } => e != null);
        return pickRoundLeaderSlot(entries);
    });

    function truthInsideRange(low: number, high: number, t: number | null | undefined): boolean {
        if (t == null || !Number.isFinite(t) || t <= 0) return false;
        return t >= low && t <= high;
    }

    function formatWinklerLoss(loss: number | null | undefined): string {
        if (loss == null || !Number.isFinite(loss)) return '—';
        return loss.toFixed(2);
    }
</script>

<div class="snl">
    <div class="explainer card-pad">
        {#if showTruth && truth != null && truth > 0}
            {#if hasRevealScores}
                <p>
                    <strong>Reveal.</strong>
                    Each card shows <strong>accuracy</strong> (point estimate) and <strong>interval</strong> points
                    (log-Winkler score at α = {INTERVAL_ALPHA} for that player's 90% band). Lower Winkler loss S (orders of
                    magnitude on the log scale) → more interval points (up to {INTERVAL_MAX}). The
                    <strong>gold beam</strong> is the true answer — narrower bands that still contain it score higher; very
                    wide bands have high loss and few interval points.
                </p>
            {:else}
                <p>
                    <strong>Reveal.</strong>
                    Each card is one player. The <em>tinted bar</em> is their <strong>90% confidence range</strong>
                    (low–high on the estimate slider). The colored <em>dot</em> is their <strong>estimate</strong>. The
                    <strong>vertical gold line</strong> on each bar marks the <strong>correct answer</strong> at that position
                    on the same log scale from the question minimum (left) to maximum (right).
                </p>
            {/if}
        {:else}
            <p>
                <strong>Discussion.</strong>
                Compare estimates before the answer is shown. Each card is one player: numbers plus a
                <strong>log-scale bar</strong> matching the estimate slider (min left, max right). The
                <em>tinted bar</em> is their <strong>90% confidence range</strong>; the colored <em>dot</em> is their
                <strong>estimate</strong>. The answer is still hidden.
            </p>
        {/if}
    </div>

    {#if playersWithSubs.length > 0}
        <div class="summaries">
            <h4 class="summaries-sub">Numbers at a glance</h4>
            <ul class="summary-list">
                {#each summaryPlayers as p (p.slotIndex)}
                    {@const s = subFor(p.slotIndex)!}
                    {@const l = pct(s.low)}
                    {@const h = pct(s.high)}
                    {@const g = pct(s.guess)}
                    {@const brk = roundBreakdown?.[String(p.slotIndex)]}
                    {@const cum = cumulativeScores?.[String(p.slotIndex)]}
                    {@const tIn =
                        showTruth && truth != null && truth > 0 ? truthInsideRange(s.low, s.high, truth) : false}
                    {@const isRoundTop = hasRevealScores && roundLeaderSlot === p.slotIndex}
                    <li class="summary-item" class:summary-item--round-top={isRoundTop} style:--accent={p.color}>
                        <div class="summary-top">
                            <span class="summary-name-row">
                                <span class="summary-name">{p.name}</span>
                                {#if isRoundTop}
                                    <span
                                        class="round-trophy"
                                        role="img"
                                        aria-label="Round winner"
                                        title="Round winner"
                                    >
                                        <span class="round-trophy-emoji" aria-hidden="true">🏆</span>
                                    </span>
                                {/if}
                            </span>
                            {#if hasRevealScores && brk}
                                <div class="score-strip" aria-label="{p.name} scores this round">
                                    <span
                                        class="score-pill"
                                        title="How close the dot is to the true answer on a log scale"
                                    >
                                        <span class="score-pill-k">Accuracy</span>
                                        <span class="score-pill-v">{brk.accuracy}</span>
                                    </span>
                                    <span
                                        class="score-pill"
                                        title="Winkler interval score (α={INTERVAL_ALPHA}): points = max(0, round({INTERVAL_MAX} − {INTERVAL_LOSS_SCALE} × loss S); S is in orders of magnitude (log₁₀)"
                                    >
                                        <span class="score-pill-k">Interval</span>
                                        <span class="score-pill-v">{brk.calibration}</span>
                                    </span>
                                    <span
                                        class="score-pill score-pill--emph"
                                        title="Sum of accuracy and interval points this round"
                                    >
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
                            {/if}
                        </div>
                        {#if hasRevealScores && brk}
                            {#if showTruth && truth != null && truth > 0}
                                <p class="verdict">
                                    {#if brk.intervalWinklerLoss != null}
                                        <span class="verdict-metric">
                                            Winkler loss S = {formatWinklerLoss(brk.intervalWinklerLoss)} (orders of mag.)
                                            →
                                            {pluralize(brk.calibration, 'interval pt')}
                                        </span>
                                        —
                                    {/if}
                                    {#if tIn}
                                        <span class="verdict-yes">{rangeVerdictText(true, p, mySlotIndex)}</span>
                                        (gold line through the band; tighter band → lower S).
                                    {:else}
                                        <span class="verdict-no">{rangeVerdictText(false, p, mySlotIndex)}</span>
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
                                        aria-hidden="true"
                                    >
                                        <span class="truth-cap" aria-hidden="true"></span>
                                    </div>
                                    <div
                                        class="truth-hit"
                                        style:left="{pct(truth)}%"
                                        title={answerTooltipValue(truth)}
                                        aria-label={answerTooltipValue(truth)}
                                    ></div>
                                {/if}
                                <div
                                    class="band"
                                    style:--c={p.color}
                                    style:left="{l}%"
                                    style:width="{Math.max(h - l, 0.35)}%"
                                    title={bandIntervalTooltip(p.name, s.low, s.high)}
                                ></div>
                                <div
                                    class="dot"
                                    style:--c={p.color}
                                    style:left="{g}%"
                                    title={guessDotTooltip(p.name, s.guess)}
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
        margin: 0 0 0.65rem;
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
        gap: 0.35rem 0.5rem;
        width: 100%;
    }

    .summary-name-row {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        flex-wrap: wrap;
        min-width: 0;
    }

    .round-trophy {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
    }

    .round-trophy-emoji {
        font-size: 1.35rem;
        line-height: 1;
        display: block;
        filter: drop-shadow(0 0 5px rgba(250, 204, 21, 0.45));
        animation: round-trophy-bob 2s ease-in-out infinite;
    }

    @keyframes round-trophy-bob {
        0%,
        100% {
            transform: translateY(0) rotate(0deg);
        }
        25% {
            transform: translateY(-2px) rotate(-4deg);
        }
        75% {
            transform: translateY(-2px) rotate(4deg);
        }
    }

    .score-strip {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        margin: 0;
        margin-left: auto;
        justify-content: flex-end;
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
        pointer-events: none;
        box-shadow:
            0 0 0 1px rgba(0, 0, 0, 0.45),
            0 0 14px rgba(250, 204, 21, 0.55);
    }

    .truth-hit {
        position: absolute;
        top: -14px;
        bottom: -12px;
        width: 28px;
        margin-left: -14px;
        z-index: 6;
        cursor: help;
        background: transparent;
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
        cursor: help;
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
        cursor: help;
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

        .round-trophy-emoji {
            animation: none !important;
        }
    }
</style>
