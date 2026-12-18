<script lang="ts">
    import { DEFAULT_TOY_DIAL, SeededRandom, slhDsaScheme } from '#lib/core/index.js';
    import { DEMO_SEEDS } from './catalog/demoSeeds';
    import { audioSystem, playSoundSafe, SOUNDS } from '#lib/client/audio/index.js';
    import CollisionMeter from './CollisionMeter.svelte';
    import ExplainTip from './lab/ExplainTip.svelte';
    import PlotLegend from './lab/PlotLegend.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    interface Props {
        ontaskcomplete?: () => void;
        oncollision?: () => void;
    }

    let { ontaskcomplete, oncollision }: Props = $props();

    const dial = { ...DEFAULT_TOY_DIAL, layers: 1 as const, treeHeight: 3 };
    const keys = slhDsaScheme.generateKeys(new SeededRandom(DEMO_SEEDS.merkle), dial);
    const capacity = keys.publicKey.leafCount;

    let signedLeaves = $state<number[]>([]);
    let collisions = $state(0);
    let status = $state(`Stateless leaf pick among ${capacity} leaves. Sign to fill the meter.`);

    const legend = [
        { label: 'Used leaf', color: '#fbbf24', pattern: 'dot' as const },
        { label: 'Collided leaf (reused!)', color: '#f87171', pattern: 'dot' as const },
        { label: 'Free leaf', color: '#334155', pattern: 'dashed' as const }
    ];

    function hitCount(index: number): number {
        return signedLeaves.filter(leaf => leaf === index).length;
    }

    function signNext() {
        const message = `msg-${signedLeaves.length}`;
        const signed = slhDsaScheme.sign(keys.secret, message, new SeededRandom(signedLeaves.length + 1));
        const leaf = signed.signature.leafIndex;
        const ok = slhDsaScheme.verify(keys.publicKey, message, signed.signature);
        const collision = signedLeaves.includes(leaf);
        signedLeaves = [...signedLeaves, leaf];
        playSoundSafe(audioSystem, collision ? SOUNDS.WARNING : ok ? SOUNDS.SIGN : SOUNDS.QUIZ_BAD);
        if (collision) {
            collisions += 1;
            oncollision?.();
        }
        status = ok
            ? `Signed ${message} → leaf ${leaf}${collision ? ' (collision! Birthday bound hit in this tiny toy tree)' : ''}.`
            : 'Verify failed.';
        if (signedLeaves.length >= 3) ontaskcomplete?.();
    }

    function resetTree() {
        signedLeaves = [];
        collisions = 0;
        status = `Reset. Stateless leaf pick among ${capacity} leaves.`;
    }
</script>

<div class="view" data-testid="hypertree-view">
    <header class="head">
        <ToyBadge />
        <h3>SLH-DSA (SPHINCS+) toy hypertree</h3>
        <ExplainTip
            text="Leaves are chosen from the message hash — there is no ticket counter. Toy trees are tiny so collisions show up quickly."
            testid="hypertree-tip"
        />
    </header>

    <div class="checklist" aria-label="Exploration goals">
        <span class="step-pill" class:done={signedLeaves.length >= 3}>
            {signedLeaves.length >= 3 ? '✓' : '1.'} Sign at least 3 messages ({Math.min(signedLeaves.length, 3)}/3)
        </span>
        <span class="step-pill" class:done={collisions > 0}>
            {collisions > 0 ? '✓' : '2.'} Witness a leaf collision (bonus)
        </span>
    </div>

    <div class="leaves" aria-label="Leaf usage">
        {#each Array(capacity) as _, index}
            {@const count = hitCount(index)}
            <span
                class="leaf"
                class:used={count === 1}
                class:collided={count > 1}
                data-testid={`hypertree-leaf-${index}`}
                title={count > 1 ? `Leaf ${index} hit ${count}× (collision)` : `Leaf ${index}`}
            >
                {index}{#if count > 1}×{count}{/if}
            </span>
        {/each}
    </div>

    <PlotLegend items={legend} testid="hypertree-legend" />
    <CollisionMeter used={signedLeaves.length} {capacity} {collisions} />

    <div class="actions">
        <button type="button" data-testid="hypertree-sign" onclick={signNext}>Sign next message</button>
        {#if signedLeaves.length > 0}
            <button type="button" class="ghost" data-testid="hypertree-reset" onclick={resetTree}>Reset</button>
        {/if}
    </div>
    <p class="status" data-testid="hypertree-status" aria-live="polite">{status}</p>
</div>

<style>
    .view {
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
    .leaves {
        display: grid;
        grid-template-columns: repeat(8, minmax(0, 1fr));
        gap: 0.35rem;
    }
    .leaf {
        min-height: 40px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 0.3rem;
        border: 1px dashed #475569;
        color: #94a3b8;
        font-size: 0.8rem;
        font-weight: 700;
    }
    .leaf.used {
        border-style: solid;
        border-color: #fbbf24;
        background: color-mix(in srgb, #fbbf24 20%, #0f172a);
        color: #fef3c7;
    }
    .leaf.collided {
        border-style: solid;
        border-color: #ef4444;
        background: color-mix(in srgb, #7f1d1d 35%, #0f172a);
        color: #fecaca;
    }
    .actions {
        display: flex;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
    button {
        min-height: 44px;
        width: fit-content;
        padding: 0.4rem 0.85rem;
        border-radius: 0.35rem;
        border: 1px solid var(--game-accent-500);
        background: var(--game-accent-800);
        color: #ecfeff;
        font-weight: 600;
        cursor: pointer;
    }
    button.ghost {
        border-color: #475569;
        background: #0f172a;
        color: #cbd5e1;
    }
    button:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
</style>
