<script lang="ts">
    import type { AttackVisual } from '#lib/core/index.js';

    interface Props {
        visual: AttackVisual;
        running?: boolean;
    }

    let { visual, running = false }: Props = $props();

    const plot = 220;
    const origin = plot / 2;

    function avgPx(point: [number, number]): { x: number; y: number } {
        const scale = 8;
        return { x: origin + point[0] * scale, y: origin - point[1] * scale };
    }

    function latticePx(point: [number, number]): { x: number; y: number } {
        const scale = 8;
        return { x: origin + point[0] * scale, y: origin - point[1] * scale };
    }
</script>

<div class="trace" class:running data-testid="attacker-trace" aria-live="polite">
    {#if visual.kind === 'idle'}
        <p class="idle">Ready to attack {visual.schemeLabel}. Step or run to watch the calculation.</p>
    {:else if visual.kind === 'note'}
        <p class="note">{visual.text}</p>
    {:else if visual.kind === 'shor'}
        <div class="calc">
            <div class="eq" class:match={visual.matched}>
                <span>s = {visual.scalar}</span>
                <span>g^s = {visual.candidatePoint}</span>
                <span>public = {visual.applicable ? visual.publicPoint : '—'}</span>
            </div>
            <div class="scan" role="presentation">
                <div class="scan-fill" style="width: {Math.min(100, (visual.scalar / 96) * 100)}%"></div>
                <div
                    class="scan-mark"
                    class:match={visual.matched}
                    style="left: {Math.min(100, (visual.scalar / 96) * 100)}%"
                ></div>
            </div>
            <p class="caption">
                {visual.applicable
                    ? visual.matched
                        ? 'Discrete-log match: this scalar recreates the public point.'
                        : 'Trying the next scalar and comparing g^s with the public point.'
                    : 'This scheme has no g^s public point, so the scan cannot lock onto a secret.'}
            </p>
        </div>
    {:else if visual.kind === 'search'}
        <div class="calc">
            <div class="eq" class:match={visual.matched}>
                <span>{visual.label}</span>
                <span>candidate {visual.candidate}</span>
                <span>{visual.targetLabel}</span>
            </div>
            <div class="cells" role="presentation">
                {#each Array.from({ length: Math.min(visual.space, 32) }, (_, index) => index) as cell}
                    <span
                        class="cell"
                        class:active={cell === visual.candidate % Math.min(visual.space, 32)}
                        class:hit={visual.matched && cell === visual.candidate % Math.min(visual.space, 32)}
                    ></span>
                {/each}
            </div>
            <p class="caption">
                {visual.matched ? 'Candidate matched the target.' : 'Checking the next candidate.'}
            </p>
        </div>
    {:else if visual.kind === 'reuse'}
        <div class="calc">
            <div class="rungs">
                {#each visual.digitsA as digit, index}
                    <div class="rung-col">
                        <span class="rung-label">chain {index}</span>
                        <span class="digit a">A:{digit}</span>
                        <span class="digit b">B:{visual.digitsB[index]}</span>
                        <span class="digit min">min {visual.mins[index]}</span>
                    </div>
                {/each}
            </div>
            <p class="caption">
                {#if !visual.applicable}
                    Overlapping ladder digits are shown, but this scheme does not expose one-time rungs.
                {:else if visual.forgeable.length > 0}
                    Forgeable digests: {visual.forgeable.join(', ')}
                {:else}
                    Comparing revealed rungs from the two signatures.
                {/if}
            </p>
        </div>
    {:else if visual.kind === 'lattice'}
        <div class="calc lattice-wrap">
            <svg viewBox="0 0 {plot} {plot}" role="img" aria-label="Lattice reduction vectors">
                <line x1="0" y1={origin} x2={plot} y2={origin} class="axis" />
                <line x1={origin} y1="0" x2={origin} y2={plot} class="axis" />
                {#each visual.vectors as vector, index}
                    {@const end = latticePx(vector)}
                    <line
                        x1={origin}
                        y1={origin}
                        x2={end.x}
                        y2={end.y}
                        class="vec"
                        class:short={visual.shortened}
                        class:alt={index === 1}
                    />
                {/each}
            </svg>
            <p class="caption">
                {#if !visual.applicable}
                    No lattice basis to reduce.
                {:else if visual.shortened}
                    Reduction reached a short basis at dimension {visual.dimension}.
                {:else}
                    Combining basis vectors at dimension {visual.dimension}.
                {/if}
            </p>
        </div>
    {:else if visual.kind === 'average'}
        <div class="calc lattice-wrap">
            <svg
                viewBox="0 0 {plot} {plot}"
                role="img"
                aria-label="Averaging estimate of the ML-DSA (Dilithium) secret"
            >
                <line x1="0" y1={origin} x2={plot} y2={origin} class="axis" />
                <line x1={origin} y1="0" x2={origin} y2={plot} class="axis" />
                {#each visual.points as point, index}
                    {@const p = avgPx(point)}
                    <circle cx={p.x} cy={p.y} r="2.4" class="sample" data-testid={`attacker-avg-point-${index}`} />
                {/each}
                {#if visual.applicable}
                    {@const secret = avgPx(visual.secret)}
                    {@const estimate = avgPx(visual.estimate)}
                    <circle cx={secret.x} cy={secret.y} r="5" class="secret" />
                    <circle cx={estimate.x} cy={estimate.y} r="5" class="estimate" />
                    <line x1={estimate.x} y1={estimate.y} x2={secret.x} y2={secret.y} class="gap" />
                {/if}
            </svg>
            <p class="caption">
                {#if !visual.applicable}
                    No ML-DSA (Dilithium) response cloud to average.
                {:else}
                    {visual.samples} samples · estimate ({visual.estimate[0].toFixed(2)}, {visual.estimate[1].toFixed(
                        2
                    )}) · secret ({visual.secret[0]}, {visual.secret[1]}) · rejection {visual.rejectionEnabled
                        ? 'on'
                        : 'off'}
                {/if}
            </p>
        </div>
    {/if}
</div>

<style>
    .trace {
        min-height: 8.5rem;
        padding: 0.7rem 0.8rem;
        border-radius: 0.45rem;
        border: 1px solid #334155;
        background: #0b1220;
    }
    .trace.running {
        border-color: color-mix(in srgb, var(--game-accent-400) 55%, #334155);
    }
    .idle,
    .note,
    .caption {
        margin: 0;
        font-size: 0.8rem;
        color: #94a3b8;
        line-height: 1.4;
    }
    .note {
        color: #cbd5e1;
    }
    .calc {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
    .eq {
        display: flex;
        flex-wrap: wrap;
        gap: 0.45rem;
    }
    .eq span {
        font-variant-numeric: tabular-nums;
        font-size: 0.78rem;
        font-weight: 700;
        padding: 0.18rem 0.45rem;
        border-radius: 0.3rem;
        background: #1e293b;
        color: #e2e8f0;
    }
    .eq.match span {
        background: color-mix(in srgb, #ef4444 28%, #1e293b);
        color: #fecaca;
    }
    .scan {
        position: relative;
        height: 0.55rem;
        border-radius: 999px;
        background: #1e293b;
        overflow: hidden;
    }
    .scan-fill {
        height: 100%;
        background: var(--game-accent-400);
        transition: width 0.12s linear;
    }
    .scan-mark {
        position: absolute;
        top: -2px;
        width: 8px;
        height: 12px;
        margin-left: -4px;
        border-radius: 2px;
        background: #f8fafc;
        transition: left 0.12s linear;
    }
    .scan-mark.match {
        background: #f87171;
    }
    .cells {
        display: grid;
        grid-template-columns: repeat(16, minmax(0, 1fr));
        gap: 0.2rem;
    }
    .cell {
        height: 0.7rem;
        border-radius: 2px;
        background: #1e293b;
        transition:
            background 0.12s linear,
            transform 0.12s linear;
    }
    .cell.active {
        background: var(--game-accent-400);
        transform: scaleY(1.25);
    }
    .cell.hit {
        background: #f87171;
    }
    .rungs {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 0.35rem;
    }
    .rung-col {
        display: flex;
        flex-direction: column;
        gap: 0.18rem;
        padding: 0.35rem;
        border-radius: 0.3rem;
        background: #111827;
    }
    .rung-label {
        font-size: 0.68rem;
        color: #64748b;
    }
    .digit {
        font-size: 0.74rem;
        font-variant-numeric: tabular-nums;
        color: #e2e8f0;
    }
    .digit.a {
        color: #fbbf24;
    }
    .digit.b {
        color: #5eead4;
    }
    .digit.min {
        color: #f87171;
    }
    svg {
        width: 100%;
        max-width: 240px;
        background: #0f172a;
        border-radius: 0.4rem;
        border: 1px solid #334155;
    }
    .axis {
        stroke: #334155;
    }
    .vec {
        stroke: #94a3b8;
        stroke-width: 2.5;
        transition: all 0.18s ease;
    }
    .vec.alt {
        stroke: #a78bfa;
    }
    .vec.short {
        stroke: #f87171;
    }
    .sample {
        fill: #5eead4;
        opacity: 0.75;
    }
    .secret {
        fill: #fbbf24;
    }
    .estimate {
        fill: #f87171;
        transition:
            cx 0.16s ease,
            cy 0.16s ease;
    }
    .gap {
        stroke: #f87171;
        stroke-dasharray: 2 2;
        opacity: 0.7;
    }
</style>
