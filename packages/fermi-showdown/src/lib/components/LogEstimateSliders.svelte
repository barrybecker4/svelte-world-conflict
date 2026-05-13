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

    let trackEl = $state<HTMLDivElement | null>(null);
    let dragging = $state<'low' | 'guess' | 'high' | null>(null);
    let expanded = $state<'guess' | 'low' | 'high' | null>(null);

    const stepLow = $derived(valueToStep(axisMin, axisMax, low));
    const stepGuess = $derived(valueToStep(axisMin, axisMax, guess));
    const stepHigh = $derived(valueToStep(axisMin, axisMax, high));

    const TICKS = 9;

    const ticks = $derived.by(() => {
        const out: { step: number; label: string }[] = [];
        for (let i = 0; i < TICKS; i++) {
            const step = Math.round((i / (TICKS - 1)) * 1000);
            out.push({
                step,
                label: formatFermiNumber(stepToValue(axisMin, axisMax, step))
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
        let g = stepToValue(axisMin, axisMax, s);
        let lo = low;
        let hi = high;
        if (g < lo) lo = g;
        if (g > hi) hi = g;
        guess = Math.max(lo, Math.min(hi, g));
        low = lo;
        high = hi;
    }

    function applyLowFromStep(s: number) {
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

    function applyHighFromStep(s: number) {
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

    function onThumbPointerUp(e: PointerEvent) {
        dragging = null;
        try {
            (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        } catch {
            /* released already */
        }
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
        One log-scale axis: <strong>low</strong> and <strong>high</strong> bound your 90% range; the
        <strong>middle</strong> thumb is your point estimate. Drag any thumb or tap the rail to nudge the
        nearest one.
    </p>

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
                    <span class="tick-line"></span>
                    <span class="tick-label">{t.label}</span>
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
            <button
                type="button"
                class="thumb thumb-low"
                style:left={pct(stepLow)}
                style:z-index={zLow}
                {disabled}
                aria-label="90% low bound, {formatFermiNumber(low)}. {describeFermiNumber(low)}"
                onpointerdown={(e) => onThumbPointerDown('low', e)}
                onpointermove={onThumbPointerMove}
                onpointerup={onThumbPointerUp}
                onpointercancel={onThumbPointerUp}
                onkeydown={(e) => thumbKeydown('low', e)}
            ></button>
            <button
                type="button"
                class="thumb thumb-guess"
                style:left={pct(stepGuess)}
                style:z-index={zGuess}
                {disabled}
                aria-label="Point estimate, {formatFermiNumber(guess)}. {describeFermiNumber(guess)}"
                onpointerdown={(e) => onThumbPointerDown('guess', e)}
                onpointermove={onThumbPointerMove}
                onpointerup={onThumbPointerUp}
                onpointercancel={onThumbPointerUp}
                onkeydown={(e) => thumbKeydown('guess', e)}
            ></button>
            <button
                type="button"
                class="thumb thumb-high"
                style:left={pct(stepHigh)}
                style:z-index={zHigh}
                {disabled}
                aria-label="90% high bound, {formatFermiNumber(high)}. {describeFermiNumber(high)}"
                onpointerdown={(e) => onThumbPointerDown('high', e)}
                onpointermove={onThumbPointerMove}
                onpointerup={onThumbPointerUp}
                onpointercancel={onThumbPointerUp}
                onkeydown={(e) => thumbKeydown('high', e)}
            ></button>
        </div>
    </div>

    <p class="axis-ends" aria-hidden="true">
        <span>Min ({formatFermiNumber(axisMin)})</span>
        <span>Max ({formatFermiNumber(axisMax)})</span>
    </p>

    <p class="tap-hint" aria-hidden="true">Tap a number to see what it means in words.</p>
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
            <span class="readout-label">Point</span>
            <button
                type="button"
                class="num-readout"
                title={describeFermiNumber(guess)}
                aria-expanded={expanded === 'guess'}
                aria-label="Spelled-out amount for point estimate"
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
    .rail {
        position: relative;
        width: 100%;
        padding-top: 1.35rem;
        padding-bottom: 2.5rem;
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
        height: 1.2rem;
        pointer-events: none;
    }
    .tick {
        position: absolute;
        transform: translateX(-50%);
        display: flex;
        flex-direction: column;
        align-items: center;
    }
    .tick-line {
        width: 1px;
        height: 0.45rem;
        background: #52525b;
    }
    .tick-label {
        margin-top: 0.15rem;
        font-size: 0.62rem;
        color: #71717a;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }
    .track-slot {
        position: absolute;
        left: 0;
        right: 0;
        top: 1.45rem;
        height: 1.75rem;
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
        top: 1.45rem;
        height: 1.75rem;
        pointer-events: none;
    }
    .thumb {
        position: absolute;
        top: 50%;
        width: 1.25rem;
        height: 1.25rem;
        margin-top: -0.625rem;
        border-radius: 999px;
        border: 2px solid #fafafa;
        padding: 0;
        pointer-events: auto;
        cursor: grab;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
        transform: translateX(-50%);
    }
    .thumb:active {
        cursor: grabbing;
    }
    .thumb-low {
        background: #6366f1;
    }
    .thumb-guess {
        background: #22d3ee;
        width: 1.35rem;
        height: 1.35rem;
        margin-top: -0.675rem;
        border-width: 3px;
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
    .axis-ends {
        display: flex;
        justify-content: space-between;
        margin: -1.35rem 0 0;
        font-size: 0.68rem;
        color: #71717a;
        font-variant-numeric: tabular-nums;
    }
    .tap-hint {
        margin: 0.25rem 0 0;
        font-size: 0.7rem;
        color: #71717a;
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
