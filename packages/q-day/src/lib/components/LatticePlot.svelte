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

    const size = 280;
    const origin = size / 2;
    const scale = 18;
    const random = new SeededRandom(DEMO_SEEDS.lattice);

    const cloud = Array.from({ length: 24 }, (_, index) => {
        const target: [number, number] = [random.nextInt(FALCON_Q), 0];
        const short = signWithBasis(target, FALCON_GOOD_BASIS, true, new SeededRandom(index + 10));
        return short;
    });

    const legend = [
        { label: 'Good basis', color: '#5eead4' },
        { label: 'Public basis', color: '#f87171', pattern: 'dashed' as const },
        { label: 'Signature (short vector)', color: '#fbbf24', pattern: 'dot' as const },
        { label: 'Bound circle', color: '#94a3b8', pattern: 'dashed' as const }
    ];

    function px(vector: [number, number]): { x: number; y: number } {
        return {
            x: origin + vector[0] * scale,
            y: origin - vector[1] * scale
        };
    }

    function arrow(basis: [number, number], color: string, label: string) {
        const tip = px(basis);
        return { tip, color, label };
    }

    const goodArrows = FALCON_GOOD_BASIS.map((basis, index) => arrow(basis, '#5eead4', `good b${index}`));
    const publicArrows = FALCON_PUBLIC_BASIS.map((basis, index) => arrow(basis, '#f87171', `public b${index}`));
</script>

<div class="plot" data-testid="lattice-plot">
    <header class="head">
        <ToyBadge />
        <h3>Lattice plot (Falcon toy)</h3>
        <ExplainTip
            text="A good secret basis finds short signature vectors. The public basis is long — reduction would recover a better basis in real attacks."
            testid="lattice-plot-tip"
        />
    </header>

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
            />
            <text x={item.tip.x + 4} y={item.tip.y - 4} class="label" fill={item.color}>
                {item.label}
            </text>
        {/each}
        {#each cloud as point, index}
            {@const p = px(point)}
            <circle cx={p.x} cy={p.y} r="3.5" class="sig" data-testid={`lattice-sig-${index}`} />
        {/each}
        <defs>
            <marker id="arrowhead" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="#94a3b8" />
            </marker>
        </defs>
    </svg>

    <PlotLegend items={legend} testid="lattice-plot-legend" />
    <p class="status" data-testid="lattice-plot-status">
        Good-basis signatures stay inside the bound circle (radius {FALCON_BOUND}).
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
    .label {
        font-size: 9px;
    }
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
</style>
