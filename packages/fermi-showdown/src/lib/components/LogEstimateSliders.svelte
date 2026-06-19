<script lang="ts">
    import { onMount, tick } from 'svelte';
    import {
        describeFermiNumber,
        formatFermiNumber,
        formatThumbTooltipNumber
    } from '$lib/game/formatNumber';
    import { stepToValue, valueToStep } from '$lib/client/logSliderMap';

    let {
        axisMin,
        axisMax,
        syncKey = '',
        guess = $bindable(1),
        low = $bindable(1),
        high = $bindable(10),
        disabled = false
    }: {
        axisMin: number;
        axisMax: number;
        /** When this changes (e.g. new question), half-span is re-read from low/guess/high. */
        syncKey?: string;
        guess: number;
        low: number;
        high: number;
        disabled?: boolean;
    } = $props();

    /** Desired half-width in slider steps (0–1000); may exceed usable width when the center is near an axis end. */
    let halfSpanSteps = $state(0);

    function initHalfSpanFromTriple() {
        const sG = valueToStep(axisMin, axisMax, guess);
        const sL = valueToStep(axisMin, axisMax, low);
        const sH = valueToStep(axisMin, axisMax, high);
        const wL = sG - sL;
        const wR = sH - sG;
        const w =
            wL === wR
                ? Math.max(0, Math.min(wL, sG, 1000 - sG))
                : Math.max(0, Math.min(wL, wR, sG, 1000 - sG));
        halfSpanSteps = w;
        if (wL !== wR) {
            low = stepToValue(axisMin, axisMax, sG - w);
            high = stepToValue(axisMin, axisMax, sG + w);
        }
    }

    $effect(() => {
        void syncKey;
        void axisMin;
        void axisMax;
        initHalfSpanFromTriple();
    });

    /** Normalize asymmetric triples from the server without changing `syncKey` (e.g. reconnect). */
    $effect(() => {
        void guess;
        void low;
        void high;
        void axisMin;
        void axisMax;
        const sG = valueToStep(axisMin, axisMax, guess);
        const sL = valueToStep(axisMin, axisMax, low);
        const sH = valueToStep(axisMin, axisMax, high);
        const wL = sG - sL;
        const wR = sH - sG;
        if (wL === wR) return;
        const w = Math.max(0, Math.min(wL, wR, sG, 1000 - sG));
        low = stepToValue(axisMin, axisMax, sG - w);
        high = stepToValue(axisMin, axisMax, sG + w);
        halfSpanSteps = w;
    });

    let trackEl = $state<HTMLDivElement | null>(null);
    let dragging = $state<'low' | 'guess' | 'high' | null>(null);
    let expanded = $state<'guess' | 'low' | 'high' | null>(null);
    let hoverThumb = $state<'low' | 'guess' | 'high' | null>(null);
    let focusThumb = $state<'low' | 'guess' | 'high' | null>(null);

    function showThumbTooltip(thumb: 'low' | 'guess' | 'high'): boolean {
        if (disabled) return false;
        return (
            dragging === thumb ||
            hoverThumb === thumb ||
            focusThumb === thumb
        );
    }

    let tooltipLowEl = $state<HTMLSpanElement | null>(null);
    let tooltipGuessEl = $state<HTMLSpanElement | null>(null);
    let tooltipHighEl = $state<HTMLSpanElement | null>(null);

    const TOOLTIP_VIEW_PAD = 8;
    let tooltipShiftX = $state({ low: 0, guess: 0, high: 0 });

    function layoutThumbTooltipShifts() {
        if (typeof window === 'undefined') return;
        const next = { low: 0, guess: 0, high: 0 };
        const rail = trackEl?.getBoundingClientRect();
        const useRail = rail && rail.width >= 32;
        const docW = document.documentElement.clientWidth;
        const boundsLeft = useRail ? rail.left : 0;
        const boundsRight = useRail ? rail.right : docW;
        const items: [
            'low' | 'guess' | 'high',
            HTMLSpanElement | null,
            boolean
        ][] = [
            ['low', tooltipLowEl, showThumbTooltip('low')],
            ['guess', tooltipGuessEl, showThumbTooltip('guess')],
            ['high', tooltipHighEl, showThumbTooltip('high')]
        ];
        for (const [key, el, show] of items) {
            if (!show || !el) continue;
            const anchor = el.parentElement;
            if (!anchor) continue;
            const ar = anchor.getBoundingClientRect();
            const cx = ar.left + ar.width / 2;
            const w = el.getBoundingClientRect().width;
            const halfW = w / 2;
            const minC = boundsLeft + TOOLTIP_VIEW_PAD + halfW;
            const maxC = boundsRight - TOOLTIP_VIEW_PAD - halfW;
            const midCx = (boundsLeft + boundsRight) / 2;
            const targetCx =
                minC > maxC
                    ? midCx
                    : Math.max(minC, Math.min(maxC, cx));
            next[key] = targetCx - cx;
        }
        tooltipShiftX = next;
    }

    $effect(() => {
        void low;
        void guess;
        void high;
        void dragging;
        void hoverThumb;
        void focusThumb;
        void disabled;
        void tooltipLowEl;
        void tooltipGuessEl;
        void tooltipHighEl;
        void trackEl;
        if (disabled) {
            tooltipShiftX = { low: 0, guess: 0, high: 0 };
            return;
        }
        const anyTip =
            showThumbTooltip('low') ||
            showThumbTooltip('guess') ||
            showThumbTooltip('high');
        if (!anyTip) {
            tooltipShiftX = { low: 0, guess: 0, high: 0 };
            return;
        }
        requestAnimationFrame(() => {
            tick().then(() => {
                layoutThumbTooltipShifts();
            });
        });
    });

    onMount(() => {
        const onViewportChange = () => layoutThumbTooltipShifts();
        window.addEventListener('resize', onViewportChange);
        window.addEventListener('scroll', onViewportChange, true);
        return () => {
            window.removeEventListener('resize', onViewportChange);
            window.removeEventListener('scroll', onViewportChange, true);
        };
    });

    const stepLow = $derived(valueToStep(axisMin, axisMax, low));
    const stepGuess = $derived(valueToStep(axisMin, axisMax, guess));
    const stepHigh = $derived(valueToStep(axisMin, axisMax, high));

    const TICKS = 9;

    function formatTickLabel(value: number): string {
        return formatFermiNumber(value).replace('×10^', 'e');
    }

    const ticks = $derived.by(() => {
        const out: { step: number; label: string }[] = [];
        for (let i = 0; i < TICKS; i++) {
            const step = Math.round((i / (TICKS - 1)) * 1000);
            out.push({
                step,
                label: formatTickLabel(stepToValue(axisMin, axisMax, step))
            });
        }
        return out;
    });

    function pct(step: number): string {
        return `${(step / 1000) * 100}%`;
    }

    function clientXToStep(clientX: number): number {
        if (!trackEl) return 0;
        const r = trackEl.getBoundingClientRect();
        const w = r.width || 1;
        const t = Math.max(0, Math.min(1, (clientX - r.left) / w));
        return Math.round(t * 1000);
    }

    function applyGuessFromStep(s: number) {
        const sG = Math.max(0, Math.min(1000, Math.round(s)));
        const wEff = Math.max(
            0,
            Math.min(halfSpanSteps, sG, 1000 - sG)
        );
        guess = stepToValue(axisMin, axisMax, sG);
        low = stepToValue(axisMin, axisMax, sG - wEff);
        high = stepToValue(axisMin, axisMax, sG + wEff);
    }

    function applyLowFromStep(s: number) {
        const sLRaw = Math.max(0, Math.min(1000, Math.round(s)));
        const sG = valueToStep(axisMin, axisMax, guess);
        const sL = Math.min(sLRaw, sG);
        const w = Math.max(0, Math.min(sG - sL, sG, 1000 - sG));
        halfSpanSteps = w;
        low = stepToValue(axisMin, axisMax, sG - w);
        high = stepToValue(axisMin, axisMax, sG + w);
    }

    function applyHighFromStep(s: number) {
        const sHRaw = Math.max(0, Math.min(1000, Math.round(s)));
        const sG = valueToStep(axisMin, axisMax, guess);
        const sH = Math.max(sHRaw, sG);
        const w = Math.max(0, Math.min(sH - sG, sG, 1000 - sG));
        halfSpanSteps = w;
        low = stepToValue(axisMin, axisMax, sG - w);
        high = stepToValue(axisMin, axisMax, sG + w);
    }

    function applyByThumb(thumb: 'low' | 'guess' | 'high', s: number) {
        if (thumb === 'low') applyLowFromStep(s);
        else if (thumb === 'guess') applyGuessFromStep(s);
        else applyHighFromStep(s);
    }

    function onTrackPointerDown(e: PointerEvent) {
        if (disabled) return;
        if ((e.target as HTMLElement).closest('.thumb')) return;
        const s = clientXToStep(e.clientX);
        const dL = Math.abs(s - stepLow);
        const dG = Math.abs(s - stepGuess);
        const dH = Math.abs(s - stepHigh);
        const which =
            dL <= dG && dL <= dH ? 'low' : dH <= dG ? 'high' : 'guess';
        applyByThumb(which, s);
    }

    function onThumbPointerDown(
        thumb: 'low' | 'guess' | 'high',
        e: PointerEvent
    ) {
        if (disabled) return;
        e.stopPropagation();
        dragging = thumb;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }

    function onThumbPointerMove(e: PointerEvent) {
        if (!dragging) return;
        applyByThumb(dragging, clientXToStep(e.clientX));
    }

    function onThumbPointerUp(
        thumb: 'low' | 'guess' | 'high',
        e: PointerEvent
    ) {
        dragging = null;
        try {
            (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        } catch {
            /* released already */
        }
        const el = e.currentTarget as HTMLElement;
        if (hoverThumb === thumb && !el.matches(':hover')) {
            hoverThumb = null;
        }
    }

    function onThumbPointerEnter(thumb: 'low' | 'guess' | 'high') {
        if (disabled) return;
        hoverThumb = thumb;
    }

    function onThumbPointerLeave(thumb: 'low' | 'guess' | 'high') {
        if (dragging !== thumb) {
            hoverThumb = hoverThumb === thumb ? null : hoverThumb;
        }
    }

    function onThumbFocus(thumb: 'low' | 'guess' | 'high') {
        if (disabled) return;
        focusThumb = thumb;
    }

    function onThumbBlur() {
        focusThumb = null;
    }

    function thumbKeydown(thumb: 'low' | 'guess' | 'high', e: KeyboardEvent) {
        if (disabled) return;
        const cur =
            thumb === 'low'
                ? stepLow
                : thumb === 'guess'
                  ? stepGuess
                  : stepHigh;
        let next = cur;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            next = Math.max(0, cur - 1);
            e.preventDefault();
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            next = Math.min(1000, cur + 1);
            e.preventDefault();
        } else {
            return;
        }
        applyByThumb(thumb, next);
    }

    function toggleExpand(which: 'guess' | 'low' | 'high') {
        if (disabled) return;
        expanded = expanded === which ? null : which;
    }

    const zLow = $derived(dragging === 'low' ? 6 : 2);
    const zGuess = $derived(dragging === 'guess' ? 6 : 4);
    const zHigh = $derived(dragging === 'high' ? 6 : 3);
</script>

<div class="wrap" class:disabled>
    <p class="lead">
        One log-scale axis: <strong>low</strong> and <strong>high</strong> are always equally far from
        your <strong>estimate</strong> (in log space). Drag the outer thumbs to set how wide your
        90% range is, drag the center to move both bounds together, or tap the rail to nudge the
        nearest thumb.
    </p>

    <div class="rail-wrap">
        <div
            class="rail"
            bind:this={trackEl}
            class:dragging={dragging !== null}
            role="group"
            aria-label="Log-scale axis; tap the rail to move the nearest thumb, or drag the thumbs"
            onpointerdown={onTrackPointerDown}
        >
            <div class="ticks" aria-hidden="true">
                {#each ticks as t (t.step)}
                    <span class="tick" style:left={pct(t.step)}>
                        <span class="tick-label">{t.label}</span>
                        <span class="tick-line"></span>
                    </span>
                {/each}
            </div>

            <div class="track-slot">
                <div class="track-line" aria-hidden="true"></div>
                <div
                    class="range-fill"
                    aria-hidden="true"
                    style:left={pct(Math.min(stepLow, stepHigh))}
                    style:width="{Math.max(
                        Math.abs(stepHigh - stepLow) / 10,
                        0.35
                    )}%"
                ></div>
            </div>

            <div class="thumbs">
                <div
                    class="thumb-anchor"
                    style:left={pct(stepLow)}
                    style:z-index={zLow}
                >
                    {#if showThumbTooltip('low')}
                        <span
                            bind:this={tooltipLowEl}
                            class="thumb-tooltip"
                            role="tooltip"
                            style:transform="translateX(calc(-50% + {tooltipShiftX.low}px))"
                            >{formatThumbTooltipNumber(low)}</span
                        >
                    {/if}
                    <button
                        type="button"
                        class="thumb thumb-low"
                        {disabled}
                        aria-label="90% low bound, {formatFermiNumber(low)}. {describeFermiNumber(low)}"
                        onpointerdown={(e) => onThumbPointerDown('low', e)}
                        onpointermove={onThumbPointerMove}
                        onpointerup={(e) => onThumbPointerUp('low', e)}
                        onpointercancel={(e) => onThumbPointerUp('low', e)}
                        onpointerenter={() => onThumbPointerEnter('low')}
                        onpointerleave={() => onThumbPointerLeave('low')}
                        onfocus={() => onThumbFocus('low')}
                        onblur={onThumbBlur}
                        onkeydown={(e) => thumbKeydown('low', e)}
                    ></button>
                </div>
                <div
                    class="thumb-anchor"
                    style:left={pct(stepGuess)}
                    style:z-index={zGuess}
                >
                    {#if showThumbTooltip('guess')}
                        <span
                            bind:this={tooltipGuessEl}
                            class="thumb-tooltip"
                            role="tooltip"
                            style:transform="translateX(calc(-50% + {tooltipShiftX.guess}px))"
                            >{formatThumbTooltipNumber(guess)}</span
                        >
                    {/if}
                    <button
                        type="button"
                        class="thumb thumb-guess"
                        {disabled}
                        aria-label="Estimate, {formatFermiNumber(guess)}. {describeFermiNumber(guess)}"
                        onpointerdown={(e) => onThumbPointerDown('guess', e)}
                        onpointermove={onThumbPointerMove}
                        onpointerup={(e) => onThumbPointerUp('guess', e)}
                        onpointercancel={(e) => onThumbPointerUp('guess', e)}
                        onpointerenter={() => onThumbPointerEnter('guess')}
                        onpointerleave={() => onThumbPointerLeave('guess')}
                        onfocus={() => onThumbFocus('guess')}
                        onblur={onThumbBlur}
                        onkeydown={(e) => thumbKeydown('guess', e)}
                    ></button>
                </div>
                <div
                    class="thumb-anchor"
                    style:left={pct(stepHigh)}
                    style:z-index={zHigh}
                >
                    {#if showThumbTooltip('high')}
                        <span
                            bind:this={tooltipHighEl}
                            class="thumb-tooltip"
                            role="tooltip"
                            style:transform="translateX(calc(-50% + {tooltipShiftX.high}px))"
                            >{formatThumbTooltipNumber(high)}</span
                        >
                    {/if}
                    <button
                        type="button"
                        class="thumb thumb-high"
                        {disabled}
                        aria-label="90% high bound, {formatFermiNumber(high)}. {describeFermiNumber(high)}"
                        onpointerdown={(e) => onThumbPointerDown('high', e)}
                        onpointermove={onThumbPointerMove}
                        onpointerup={(e) => onThumbPointerUp('high', e)}
                        onpointercancel={(e) => onThumbPointerUp('high', e)}
                        onpointerenter={() => onThumbPointerEnter('high')}
                        onpointerleave={() => onThumbPointerLeave('high')}
                        onfocus={() => onThumbFocus('high')}
                        onblur={onThumbBlur}
                        onkeydown={(e) => thumbKeydown('high', e)}
                    ></button>
                </div>
            </div>
        </div>
    </div>

    <div class="readouts">
        <div class="readout">
            <span class="readout-label">Low (90%)</span>
            <button
                type="button"
                class="num-readout"
                title={describeFermiNumber(low)}
                aria-expanded={expanded === 'low'}
                aria-label="Spelled-out amount for low estimate"
                onclick={() => toggleExpand('low')}
                {disabled}
            >{formatFermiNumber(low)}</button>
            {#if expanded === 'low'}
                <span class="full-desc">{describeFermiNumber(low)}</span>
            {/if}
        </div>
        <div class="readout readout-center">
            <span class="readout-label">Estimate</span>
            <button
                type="button"
                class="num-readout"
                title={describeFermiNumber(guess)}
                aria-expanded={expanded === 'guess'}
                aria-label="Spelled-out amount for estimate"
                onclick={() => toggleExpand('guess')}
                {disabled}
            >{formatFermiNumber(guess)}</button>
            {#if expanded === 'guess'}
                <span class="full-desc">{describeFermiNumber(guess)}</span>
            {/if}
        </div>
        <div class="readout">
            <span class="readout-label">High (90%)</span>
            <button
                type="button"
                class="num-readout"
                title={describeFermiNumber(high)}
                aria-expanded={expanded === 'high'}
                aria-label="Spelled-out amount for high estimate"
                onclick={() => toggleExpand('high')}
                {disabled}
            >{formatFermiNumber(high)}</button>
            {#if expanded === 'high'}
                <span class="full-desc">{describeFermiNumber(high)}</span>
            {/if}
        </div>
    </div>
</div>

<style>
    .wrap {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        width: 100%;
    }
    .wrap.disabled {
        opacity: 0.55;
        pointer-events: none;
    }
    .lead {
        margin: 0 0 0.25rem;
        font-size: 0.8rem;
        line-height: 1.45;
        color: #a1a1aa;
    }
    .lead strong {
        color: #e4e4e7;
        font-weight: 600;
    }
    .rail-wrap {
        margin-inline: clamp(0.875rem, 5vw, 1.5rem);
    }
    .rail {
        --track-top: 1.45rem;
        --track-slot-h: 1.75rem;
        position: relative;
        width: 100%;
        padding-top: 1.4rem;
        padding-bottom: 2rem;
        touch-action: none;
        cursor: pointer;
    }
    .rail.dragging {
        cursor: grabbing;
    }
    .ticks {
        position: absolute;
        left: 0;
        right: 0;
        top: 0;
        height: calc(var(--track-top) + var(--track-slot-h) / 2);
        pointer-events: none;
    }
    .tick {
        position: absolute;
        bottom: 0;
        transform: translateX(-50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-end;
        gap: 0.1rem;
    }
    .tick-line {
        width: 1px;
        height: 0.58rem;
        background: #8b8b9a;
        flex-shrink: 0;
    }
    .tick-label {
        font-size: 0.75rem;
        font-weight: 500;
        line-height: 1.2;
        color: #a1a1aa;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }
    /* Reduce tick density on narrow screens to prevent label overlap. */
    /* With TICKS=9, hiding even children leaves 5 evenly-spaced ticks. */
    @media (max-width: 30rem) {
        .tick:nth-child(even) {
            display: none;
        }
    }
    /* On very narrow screens, keep only first, middle (5th), and last tick. */
    @media (max-width: 20rem) {
        .tick:not(:first-child):not(:last-child):not(:nth-child(5)) {
            display: none;
        }
    }
    .track-slot {
        position: absolute;
        left: 0;
        right: 0;
        top: var(--track-top);
        height: var(--track-slot-h);
        pointer-events: none;
    }
    .track-line {
        position: absolute;
        left: 0;
        right: 0;
        top: 50%;
        height: 6px;
        margin-top: -3px;
        border-radius: 3px;
        background: #3f3f46;
    }
    .range-fill {
        position: absolute;
        top: 50%;
        height: 6px;
        margin-top: -3px;
        border-radius: 3px;
        background: rgba(34, 211, 238, 0.22);
        box-shadow: inset 0 0 0 1px rgba(34, 211, 238, 0.35);
    }
    .thumbs {
        position: absolute;
        left: 0;
        right: 0;
        top: var(--track-top);
        height: var(--track-slot-h);
        pointer-events: none;
    }
    .thumb-anchor {
        position: absolute;
        top: 50%;
        transform: translateX(-50%);
        pointer-events: none;
    }
    .thumb-tooltip {
        position: absolute;
        bottom: calc(100% + 0.5rem);
        left: 50%;
        padding: 0.2rem 0.45rem;
        border-radius: 4px;
        font-size: 0.65rem;
        line-height: 1.25;
        font-variant-numeric: tabular-nums;
        color: #fafafa;
        background: #18181b;
        border: 1px solid #3f3f46;
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.5);
        width: max-content;
        max-width: min(22rem, 92vw);
        white-space: nowrap;
        text-align: center;
        word-break: normal;
        overflow-wrap: normal;
        pointer-events: none;
        z-index: 8;
    }
    .thumb {
        position: relative;
        top: auto;
        left: auto;
        transform: none;
        width: 1.05rem;
        height: 1.05rem;
        margin-top: -0.525rem;
        border-radius: 999px;
        border: 2px solid #fafafa;
        padding: 0;
        pointer-events: auto;
        cursor: grab;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
        display: block;
    }
    .thumb:active {
        cursor: grabbing;
    }
    .thumb-low {
        background: #6366f1;
    }
    .thumb-guess {
        background: #22d3ee;
        width: 1.15rem;
        height: 1.15rem;
        margin-top: -0.575rem;
        border-width: 2px;
    }
    .thumb-high {
        background: #f97316;
    }
    .thumb:focus-visible {
        outline: 2px solid #fafafa;
        outline-offset: 2px;
    }
    .thumb:disabled {
        cursor: not-allowed;
    }
    .readouts {
        display: grid;
        grid-template-columns: 1fr 1fr 1fr;
        gap: 0.5rem;
        align-items: start;
    }
    .readout {
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
        min-width: 0;
    }
    .readout-center {
        align-items: center;
        text-align: center;
    }
    .readout:not(.readout-center) {
        align-items: flex-start;
    }
    .readout:not(.readout-center):last-child {
        align-items: flex-end;
        text-align: right;
    }
    .readout-label {
        font-size: 0.72rem;
        color: #a1a1aa;
        text-transform: uppercase;
        letter-spacing: 0.04em;
    }
    .readout-center .readout-label {
        text-align: center;
    }
    .full-desc {
        font-size: 0.68rem;
        line-height: 1.35;
        color: #a1a1aa;
        max-width: 100%;
    }
    .readout-center .full-desc {
        text-align: center;
    }
    .num-readout {
        margin: 0;
        padding: 0;
        border: none;
        background: none;
        font: inherit;
        font-size: 0.95rem;
        font-variant-numeric: tabular-nums;
        color: #a5f3fc;
        cursor: pointer;
        text-decoration: underline dotted;
        text-underline-offset: 2px;
    }
    .readout:not(.readout-center) .num-readout {
        text-align: inherit;
    }
    .wrap.disabled .num-readout {
        cursor: default;
        text-decoration: none;
    }
</style>
