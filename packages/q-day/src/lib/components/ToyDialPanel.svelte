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

    let dial = $state<ToyDial>({
        ...DEFAULT_TOY_DIAL,
        lattice: { ...DEFAULT_TOY_DIAL.lattice }
    });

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
</script>

<div class="panel" data-testid="toy-dial-panel">
    <header class="head">
        <ToyBadge />
        <h3>Toy dials</h3>
        <ExplainTip
            text="These knobs only change the toy. Real schemes use fixed, much larger parameters."
            testid="toy-dial-tip"
        />
    </header>

    <div class="dials">
        <RangeControl
            label="Hash bits"
            min={2}
            max={8}
            bind:value={dial.hashBits}
            tip="Smaller hash bits make brute-force and Grover cheaper in the toy."
            testid="dial-hash-bits"
        />
        <RangeControl
            label="Tree height"
            min={1}
            max={4}
            bind:value={dial.treeHeight}
            tip="Taller Merkle trees hold more one-time leaves (capacity)."
            testid="dial-tree-height"
        />
        <RangeControl
            label="Lattice dimension"
            min={2}
            max={12}
            bind:value={dial.lattice.dimension}
            tip="Attack cost explodes with dimension; the toy still draws 2D math."
            testid="dial-dimension"
        />
        <RangeControl
            label="Challenge bits"
            min={1}
            max={4}
            bind:value={dial.challengeBits}
            tip="Guessing a challenge succeeds with probability about 2^-bits."
            testid="dial-challenge-bits"
        />
    </div>

    <dl class="costs" data-testid="toy-dial-costs">
        <div>
            <dt>Brute-force cost</dt>
            <dd>{costs.brute}</dd>
        </div>
        <div>
            <dt>Grover cost</dt>
            <dd>{costs.grover}</dd>
        </div>
        <div>
            <dt>Lattice-reduction cost</dt>
            <dd>{costs.lattice}</dd>
        </div>
        <div>
            <dt>Guesser cost</dt>
            <dd>{costs.guesser}</dd>
        </div>
    </dl>

    <p class="status" data-testid="toy-dial-status">Live estimatedCost() readouts for the current dial settings.</p>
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
    .dials {
        display: grid;
        gap: 0.75rem;
    }
    .costs {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.5rem;
        margin: 0;
    }
    .costs div {
        padding: 0.5rem 0.65rem;
        border-radius: 0.35rem;
        background: #0f172a;
        border: 1px solid #334155;
    }
    dt {
        font-size: 0.75rem;
        color: #94a3b8;
    }
    dd {
        margin: 0.15rem 0 0;
        font-size: 1.1rem;
        font-weight: 700;
        color: var(--game-accent-300);
    }
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
</style>
