<script lang="ts">
    import {
        DEFAULT_TOY_DIAL,
        SeededRandom,
        createBruteForceAttacker,
        createGroverAttacker,
        createLatticeReductionAttacker,
        createGuesserAttacker,
        type ToyDial
    } from '#lib/core/index.js';
    import ExplainTip from './lab/ExplainTip.svelte';
    import RangeControl from './lab/RangeControl.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    interface Props {
        dial?: ToyDial;
    }

    let {
        dial = $bindable<ToyDial>({
            ...DEFAULT_TOY_DIAL,
            lattice: { ...DEFAULT_TOY_DIAL.lattice }
        })
    }: Props = $props();

    const PRESETS: Array<{
        id: string;
        label: string;
        values: Pick<ToyDial, 'hashBits' | 'treeHeight' | 'challengeBits'> & { dimension: number };
    }> = [
        {
            id: 'tiny',
            label: 'Tiny toy (default)',
            values: { hashBits: 4, treeHeight: 3, dimension: 2, challengeBits: 1 }
        },
        { id: 'medium', label: 'Medium toy', values: { hashBits: 6, treeHeight: 4, dimension: 6, challengeBits: 3 } },
        { id: 'hard', label: 'Hard toy', values: { hashBits: 8, treeHeight: 4, dimension: 12, challengeBits: 4 } }
    ];

    function applyPreset(values: (typeof PRESETS)[number]['values']) {
        dial.hashBits = values.hashBits;
        dial.treeHeight = values.treeHeight;
        dial.lattice.dimension = values.dimension;
        dial.challengeBits = values.challengeBits;
    }

    const costs = $derived({
        brute: createBruteForceAttacker({
            hashBits: dial.hashBits,
            target: 0,
            predicate: () => false
        }).estimatedCost(dial),
        grover: createGroverAttacker(dial.hashBits).estimatedCost(dial),
        lattice: createLatticeReductionAttacker(dial.lattice.dimension).estimatedCost(dial),
        guesser: createGuesserAttacker(dial.challengeBits, new SeededRandom(1), () => false).estimatedCost(dial)
    });

    const treeCapacity = $derived(1 << dial.treeHeight);
    const birthdayBound = $derived(Math.max(1, Math.round(Math.sqrt(treeCapacity))));

    const maxLog = $derived(Math.log2(1024));
    function barPct(val: number): number {
        if (val <= 1) return 8;
        return Math.min(100, Math.max(8, Math.round((Math.log2(val) / maxLog) * 100)));
    }
</script>

<div class="panel" data-testid="toy-dial-panel">
    <header class="head">
        <ToyBadge />
        <h3>Toy dials</h3>
        <ExplainTip
            text="These knobs only change the toy. Real standards use vastly larger fixed parameters."
            testid="toy-dial-tip"
        />
    </header>

    <div class="presets" role="group" aria-label="Dial presets">
        {#each PRESETS as preset (preset.id)}
            <button
                type="button"
                class="preset-btn"
                data-testid={`dial-preset-${preset.id}`}
                onclick={() => applyPreset(preset.values)}
            >
                {preset.label}
            </button>
        {/each}
    </div>

    <div class="dials">
        <RangeControl
            label="Hash bits"
            min={2}
            max={8}
            bind:value={dial.hashBits}
            tip="Classical brute force scales as 2^bits; quantum Grover scales as √(2^bits) = 2^(bits/2)."
            testid="dial-hash-bits"
        />
        <RangeControl
            label="Tree height"
            min={1}
            max={4}
            bind:value={dial.treeHeight}
            tip="A Merkle tree of height h holds 2^h one-time leaves; stateless birthday collisions appear around √(2^h) signatures."
            testid="dial-tree-height"
        />
        <RangeControl
            label="Lattice dimension"
            min={2}
            max={12}
            bind:value={dial.lattice.dimension}
            tip="2D lattice reduction is instant; attack cost explodes exponentially with dimension."
            testid="dial-dimension"
        />
        <RangeControl
            label="Challenge bits"
            min={1}
            max={4}
            bind:value={dial.challengeBits}
            tip="Guessing a Fiat-Shamir challenge succeeds with probability about 2^-bits."
            testid="dial-challenge-bits"
        />
    </div>

    <dl class="costs" data-testid="toy-dial-costs">
        <div>
            <dt>Brute-force cost (2^{dial.hashBits})</dt>
            <dd>{costs.brute.toLocaleString()}</dd>
            <div class="scale-track" role="presentation">
                <div class="scale-fill" style="width: {barPct(costs.brute)}%"></div>
            </div>
            <span class="real-note">Real SHA-256: 2^256</span>
        </div>
        <div>
            <dt>Grover cost (√2^{dial.hashBits})</dt>
            <dd>{costs.grover.toLocaleString()}</dd>
            <div class="scale-track" role="presentation">
                <div class="scale-fill grover" style="width: {barPct(costs.grover)}%"></div>
            </div>
            <span class="real-note">Real SHA-256: ~2^128 (square-root speedup)</span>
        </div>
        <div>
            <dt>Lattice-reduction cost (dim {dial.lattice.dimension})</dt>
            <dd>{costs.lattice.toLocaleString()}</dd>
            <div class="scale-track" role="presentation">
                <div class="scale-fill lattice" style="width: {barPct(costs.lattice)}%"></div>
            </div>
            <span class="real-note">Real ML-DSA (Dilithium) / Falcon (FN-DSA): dim 512–1024</span>
        </div>
        <div>
            <dt>Guesser cost (2^{dial.challengeBits})</dt>
            <dd>{costs.guesser.toLocaleString()}</dd>
            <div class="scale-track" role="presentation">
                <div class="scale-fill" style="width: {barPct(costs.guesser)}%"></div>
            </div>
            <span class="real-note">Real Fiat-Shamir: 256-bit challenge</span>
        </div>
        <div class="wide" data-testid="toy-dial-tree-capacity">
            <dt>Merkle capacity (height {dial.treeHeight})</dt>
            <dd>{treeCapacity} leaves · ~{birthdayBound} sigs to 50% stateless collision</dd>
            <span class="real-note"
                >Real SLH-DSA (SPHINCS+) hypertree: ~2^64 leaves so random leaf reuse stays negligible</span
            >
        </div>
    </dl>

    <p class="status" data-testid="toy-dial-status">
        Live estimatedCost() readouts for hashBits={dial.hashBits}, height={dial.treeHeight}, dim={dial.lattice
            .dimension}, challengeBits={dial.challengeBits}.
    </p>
</div>

<style>
    .panel {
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
    .presets {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
    }
    .preset-btn {
        min-height: 36px;
        padding: 0.25rem 0.65rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #0f172a;
        color: #cbd5e1;
        font-size: 0.78rem;
        font-weight: 600;
        cursor: pointer;
        touch-action: manipulation;
    }
    .preset-btn:hover {
        border-color: var(--game-accent-400);
        color: #ecfeff;
    }
    .preset-btn:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .dials {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
        gap: 0.75rem;
    }
    .costs {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.55rem;
        margin: 0;
    }
    @media (max-width: 560px) {
        .costs {
            grid-template-columns: 1fr;
        }
    }
    .costs > div {
        padding: 0.55rem 0.7rem;
        border-radius: 0.4rem;
        background: #0f172a;
        border: 1px solid #334155;
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
    }
    .costs > div.wide {
        grid-column: 1 / -1;
    }
    dt {
        font-size: 0.75rem;
        color: #94a3b8;
    }
    dd {
        margin: 0;
        font-size: 1.08rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--game-accent-300);
    }
    .scale-track {
        height: 0.3rem;
        border-radius: 999px;
        background: #1e293b;
        overflow: hidden;
        margin: 0.15rem 0;
    }
    .scale-fill {
        height: 100%;
        background: var(--game-accent-400);
        transition: width 0.2s ease;
    }
    .scale-fill.grover {
        background: #fbbf24;
    }
    .scale-fill.lattice {
        background: #a78bfa;
    }
    .real-note {
        font-size: 0.7rem;
        color: #64748b;
    }
    .status {
        margin: 0;
        font-size: 0.84rem;
        color: #94a3b8;
    }
</style>
