<script lang="ts">
    import {
        FALCON_BOUND,
        FALCON_GOOD_BASIS,
        FALCON_PUBLIC_BASIS,
        FALCON_Q,
        SeededRandom,
        signWithBasis
    } from '#lib/core/index.js';
    import { DEMO_SEEDS } from './catalog/demoSeeds';
    import ExplainTip from './lab/ExplainTip.svelte';
    import PlotLegend from './lab/PlotLegend.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    interface Props {
        ontaskcomplete?: (bonus?: boolean) => void;
    }

    let { ontaskcomplete }: Props = $props();

    const size = 280;
    const origin = size / 2;
    const scale = 15;

    let activeBasis = $state<'good' | 'public'>('good');
    let gaussianEnabled = $state(true);
    let sawPublic = $state(false);
    let sawGaussianToggle = $state(false);

    const targets = (() => {
        const random = new SeededRandom(DEMO_SEEDS.lattice);
        return Array.from({ length: 24 }, () => [random.nextInt(FALCON_Q), 0] as [number, number]);
    })();

    const cloud = $derived.by(() => {
        const basis = activeBasis === 'good' ? FALCON_GOOD_BASIS : FALCON_PUBLIC_BASIS;
        return targets.map((target, index) => {
            const vec = signWithBasis(target, basis, gaussianEnabled, new SeededRandom(index + 10));
            const len = Math.hypot(vec[0], vec[1]);
            return { vec, len, valid: len <= FALCON_BOUND };
        });
    });

    const validCount = $derived(cloud.filter(item => item.valid).length);

    function pickBasis(mode: 'good' | 'public') {
        activeBasis = mode;
        if (mode === 'public') {
            sawPublic = true;
            ontaskcomplete?.(sawGaussianToggle);
        }
    }

    function toggleGaussian() {
        sawGaussianToggle = true;
        if (sawPublic) {
            ontaskcomplete?.(true);
        }
    }

    const legend = [
        { label: 'Good basis', color: '#5eead4' },
        { label: 'Public basis', color: '#f87171', pattern: 'dashed' as const },
        { label: 'Valid short sig (inside bound)', color: '#fbbf24', pattern: 'dot' as const },
        { label: 'Too long (rejected)', color: '#f87171', pattern: 'dot' as const }
    ];

    function px(vector: [number, number]): { x: number; y: number } {
        const clampedX = Math.max(-8.5, Math.min(8.5, vector[0]));
        const clampedY = Math.max(-8.5, Math.min(8.5, vector[1]));
        return {
            x: origin + clampedX * scale,
            y: origin - clampedY * scale
        };
    }

    function arrow(basis: [number, number], color: string, label: string) {
        const tip = px(basis);
        return { tip, color, label };
    }

    const goodArrows = FALCON_GOOD_BASIS.map((basis, index) => arrow(basis, '#5eead4', `good b${index}`));
    const publicArrows = FALCON_PUBLIC_BASIS.map((basis, index) => arrow(basis, '#f87171', `pub b${index}`));
</script>

<div class="plot" data-testid="lattice-plot">
    <header class="head">
        <ToyBadge />
        <h3>Lattice plot (Falcon / FN-DSA toy)</h3>
        <ExplainTip
            text="A good secret basis finds short signature vectors inside the bound circle. The skewed public basis produces long vectors that fail verification."
            testid="lattice-plot-tip"
        />
    </header>

    <div class="checklist" aria-label="Exploration goals">
        <span class="step-pill" class:done={sawPublic}>
            {sawPublic ? '✓' : '1.'} Switch to Public basis to compare vector lengths
        </span>
        <span class="step-pill" class:done={sawGaussianToggle}>
            {sawGaussianToggle ? '✓' : '2.'} Toggle Gaussian sampler (bonus)
        </span>
    </div>

    <div class="controls">
        <div class="seg" role="group" aria-label="Signing basis">
            <button
                type="button"
                class:active={activeBasis === 'good'}
                data-testid="lattice-basis-good"
                onclick={() => pickBasis('good')}
            >
                Good (secret) basis
            </button>
            <button
                type="button"
                class:active={activeBasis === 'public'}
                data-testid="lattice-basis-public"
                onclick={() => pickBasis('public')}
            >
                Public (skewed) basis
            </button>
        </div>

        <label class="toggle">
            <input
                type="checkbox"
                data-testid="lattice-gaussian"
                bind:checked={gaussianEnabled}
                onchange={toggleGaussian}
            />
            Gaussian rounding
        </label>
    </div>

    <svg viewBox="0 0 {size} {size}" role="img" aria-label="2D lattice with bases and signatures">
        <text x="8" y="16" class="axis">y</text>
        <text x={size - 18} y={size - 8} class="axis">x</text>
        <line x1="0" y1={origin} x2={size} y2={origin} class="axis-line" />
        <line x1={origin} y1="0" x2={origin} y2={size} class="axis-line" />
        <circle cx={origin} cy={origin} r={FALCON_BOUND * scale} class="bound" data-testid="lattice-bound" />
        {#each [...publicArrows, ...goodArrows] as item}
            <line
                x1={origin}
                y1={origin}
                x2={item.tip.x}
                y2={item.tip.y}
                stroke={item.color}
                stroke-width="2"
                stroke-dasharray={item.color === '#f87171' ? '5 3' : undefined}
                marker-end="url(#arrowhead)"
                opacity={item.color === '#5eead4'
                    ? activeBasis === 'good'
                        ? 1
                        : 0.35
                    : activeBasis === 'public'
                      ? 1
                      : 0.35}
            />
            <text
                x={Math.min(size - 38, Math.max(8, item.tip.x + 4))}
                y={Math.max(14, item.tip.y - 6)}
                class="label"
                fill={item.color}
            >
                {item.label}
            </text>
        {/each}
        {#each cloud as item, index}
            {@const p = px(item.vec)}
            <circle
                cx={p.x}
                cy={p.y}
                r="3.8"
                class={item.valid ? 'sig' : 'sig-bad'}
                data-testid={`lattice-sig-${index}`}
            />
        {/each}
        <defs>
            <marker id="arrowhead" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="#94a3b8" />
            </marker>
        </defs>
    </svg>

    <PlotLegend items={legend} testid="lattice-plot-legend" />
    <p class="status" data-testid="lattice-plot-status" aria-live="polite">
        {#if activeBasis === 'good'}
            Good basis ({gaussianEnabled ? 'Gaussian' : 'deterministic'} rounding):
            <strong>{validCount}/{cloud.length}</strong>
            signatures inside bound radius {FALCON_BOUND}.
            {#if !gaussianEnabled}
                Deterministic rounding leaks the secret basis shape over many signatures!
            {/if}
        {:else}
            Public basis: only <strong>{validCount}/{cloud.length}</strong> vectors fit inside bound radius {FALCON_BOUND}
            — long skewed basis vectors overshoot and fail verification!
        {/if}
    </p>
</div>

<style>
    .plot {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .head {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    .head h3 {
        margin: 0;
        font-size: 1.05rem;
    }
    .checklist {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
    }
    .step-pill {
        font-size: 0.76rem;
        font-weight: 600;
        padding: 0.2rem 0.55rem;
        border-radius: 999px;
        border: 1px solid #334155;
        background: #0f172a;
        color: #94a3b8;
    }
    .step-pill.done {
        border-color: color-mix(in srgb, #14b8a6 60%, transparent);
        background: color-mix(in srgb, #14b8a6 18%, #0f172a);
        color: #5eead4;
    }
    .controls {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        align-items: center;
    }
    .seg {
        display: inline-flex;
        gap: 0.35rem;
        flex-wrap: wrap;
    }
    .seg button {
        min-height: 40px;
        padding: 0.35rem 0.75rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #0f172a;
        color: #cbd5e1;
        font-size: 0.82rem;
        font-weight: 600;
        cursor: pointer;
    }
    .seg button.active {
        border-color: var(--game-accent-400);
        background: var(--game-accent-800);
        color: #ecfeff;
    }
    .seg button:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .toggle {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        min-height: 40px;
        font-size: 0.85rem;
        color: #e2e8f0;
        font-weight: 600;
        cursor: pointer;
    }
    svg {
        width: 100%;
        max-width: 320px;
        background: #0f172a;
        border-radius: 0.5rem;
        border: 1px solid #334155;
    }
    .axis {
        fill: #94a3b8;
        font-size: 11px;
    }
    .axis-line {
        stroke: #334155;
        stroke-width: 1;
    }
    .bound {
        fill: transparent;
        stroke: #94a3b8;
        stroke-dasharray: 4 3;
    }
    .sig {
        fill: #fbbf24;
    }
    .sig-bad {
        fill: #f87171;
    }
    .label {
        font-size: 9px;
    }
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
        line-height: 1.4;
    }
    .status strong {
        color: #f8fafc;
    }
</style>
