<script lang="ts">
    import {
        authPath,
        buildMerkleLayers,
        generateWotsKeys,
        hashNode,
        merkleRoot,
        SeededRandom,
        signWots
    } from '#lib/core/index.js';
    import { DEMO_SEEDS } from './catalog/demoSeeds';
    import ExplainTip from './lab/ExplainTip.svelte';
    import PlotLegend from './lab/PlotLegend.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    interface Props {
        ontaskcomplete?: (bonus?: boolean) => void;
    }

    let { ontaskcomplete }: Props = $props();

    const bits = 4;
    const leafCount = 8;
    const random = new SeededRandom(DEMO_SEEDS.merkle);
    const leafSecrets = Array.from({ length: leafCount }, () => generateWotsKeys(random, bits));
    const leaves = leafSecrets.map(pair => pair.publicKey.chainEnds[0]!);
    const layers = buildMerkleLayers(bits, leaves);
    const root = merkleRoot(bits, leaves);

    let selectedLeaf = $state(0);
    let signedLeaves = $state<number[]>([]);
    let path = $state(authPath(bits, leaves, 0));
    let status = $state('Click a leaf to sign and trace its authentication path up to the public root.');

    const width = 360;
    const height = 220;
    const legend = [
        { label: 'Selected leaf / path', color: '#5eead4' },
        { label: 'Auth-path sibling', color: '#fbbf24' },
        { label: 'Other node', color: '#64748b', pattern: 'dashed' as const }
    ];

    const verificationSteps = $derived.by(() => {
        const steps: Array<{
            level: number;
            left: number;
            right: number;
            parent: number;
            siblingSide: 'left' | 'right';
        }> = [];
        let current = leaves[selectedLeaf]!;
        let idx = selectedLeaf;
        for (let level = 0; level < path.length; level++) {
            const sibling = path[level]!;
            const isRightChild = idx % 2 === 1;
            const left = isRightChild ? sibling : current;
            const right = isRightChild ? current : sibling;
            const parent = hashNode(bits, left, right);
            steps.push({
                level: level + 1,
                left,
                right,
                parent,
                siblingSide: isRightChild ? 'left' : 'right'
            });
            current = parent;
            idx = Math.floor(idx / 2);
        }
        return steps;
    });

    function nodePosition(level: number, index: number, count: number) {
        const y = height - 30 - level * 50;
        const x = ((index + 0.5) / count) * (width - 40) + 20;
        return { x, y };
    }

    function pathIndexAtLevel(level: number): number {
        let current = selectedLeaf;
        for (let step = 0; step < level; step++) {
            current = Math.floor(current / 2);
        }
        return current;
    }

    function isOnPath(level: number, index: number): boolean {
        return pathIndexAtLevel(level) === index;
    }

    function isSibling(level: number, index: number): boolean {
        if (level >= layers.length - 1) return false;
        return (pathIndexAtLevel(level) ^ 1) === index;
    }

    function selectLeaf(index: number) {
        selectedLeaf = index;
        path = authPath(bits, leaves, index);
        const signature = signWots(leafSecrets[index]!.secret, `leaf-${index}`);
        const alreadyUsed = signedLeaves.includes(index);
        if (!alreadyUsed) {
            signedLeaves = [...signedLeaves, index];
        }
        status = alreadyUsed
            ? `Leaf ${index} clicked again — remember: each Merkle leaf is a one-time WOTS key! Root ${root}.`
            : `Leaf ${index} signed (digits ${signature.digits.join(',')}). Auth path [${path.join(', ')}] hashes to root ${root}.`;
        ontaskcomplete?.(signedLeaves.length >= 2);
    }
</script>

<div class="tree" data-testid="merkle-tree-view">
    <header class="head">
        <ToyBadge />
        <h3>Merkle tree</h3>
        <ExplainTip
            text="The authentication path is the siblings that prove a leaf belongs under the public root."
            testid="merkle-tree-tip"
        />
    </header>

    <div class="checklist" aria-label="Exploration goals">
        <span class="step-pill" class:done={signedLeaves.length >= 1}>
            {signedLeaves.length >= 1 ? '✓' : '1.'} Click a leaf to sign & trace auth path
        </span>
        <span class="step-pill" class:done={signedLeaves.length >= 2}>
            {signedLeaves.length >= 2 ? '✓' : '2.'} Compare a 2nd leaf's path (bonus)
        </span>
    </div>

    <div class="tree-layout">
        <svg
            viewBox="0 0 {width} {height}"
            role="img"
            aria-label="Merkle tree with eight leaves"
            data-testid="merkle-tree-svg"
        >
            <text x="8" y="14" class="axis">Root ↑ ({root})</text>
            <text x="8" y={height - 8} class="axis">Leaves (click to sign)</text>
            {#each layers as layer, level}
                {#each layer as value, index}
                    {@const pos = nodePosition(level, index, layer.length)}
                    {#if level < layers.length - 1}
                        {@const parentIndex = Math.floor(index / 2)}
                        {@const parent = nodePosition(level + 1, parentIndex, layers[level + 1]!.length)}
                        <line
                            x1={pos.x}
                            y1={pos.y}
                            x2={parent.x}
                            y2={parent.y}
                            class="edge"
                            class:active-edge={isOnPath(level, index)}
                        />
                    {/if}
                    {#if level === 0}
                        <circle
                            cx={pos.x}
                            cy={pos.y}
                            r="14"
                            class="node hit"
                            class:on-path={isOnPath(level, index)}
                            class:sibling={isSibling(level, index)}
                            role="button"
                            tabindex="0"
                            data-testid={`merkle-leaf-${index}`}
                            aria-label={`Sign leaf ${index}, value ${value}`}
                            onclick={() => selectLeaf(index)}
                            onkeydown={event => {
                                if (event.key === 'Enter' || event.key === ' ') selectLeaf(index);
                            }}
                        />
                    {:else}
                        <circle
                            cx={pos.x}
                            cy={pos.y}
                            r="12"
                            class="node"
                            class:on-path={isOnPath(level, index)}
                            class:sibling={isSibling(level, index)}
                        />
                    {/if}
                    <text x={pos.x} y={pos.y + 4} text-anchor="middle" class="node-label">{value}</text>
                {/each}
            {/each}
        </svg>

        <aside class="verify-box" data-testid="merkle-verify-steps">
            <h4>Auth-path verification (Leaf {selectedLeaf})</h4>
            <p class="verify-intro">
                Start at leaf value <strong>{leaves[selectedLeaf]}</strong> and hash with each amber sibling:
            </p>
            <ol>
                {#each verificationSteps as step (step.level)}
                    <li>
                        <code>H({step.left}, {step.right}) = {step.parent}</code>
                        <span class="step-tag">Level {step.level}</span>
                    </li>
                {/each}
            </ol>
            <p class="verify-ok">Matches public root <strong>{root}</strong> ✓</p>
        </aside>
    </div>

    <PlotLegend items={legend} testid="merkle-tree-legend" />
    <p class="status" data-testid="merkle-tree-status" aria-live="polite">{status}</p>
</div>

<style>
    .tree {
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
    .tree-layout {
        display: grid;
        grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
        gap: 0.85rem;
        align-items: start;
    }
    @media (max-width: 720px) {
        .tree-layout {
            grid-template-columns: 1fr;
        }
    }
    svg {
        width: 100%;
        background: #0f172a;
        border-radius: 0.5rem;
        border: 1px solid #334155;
    }
    .axis {
        fill: #94a3b8;
        font-size: 10px;
    }
    .edge {
        stroke: #475569;
        stroke-width: 1.5;
    }
    .edge.active-edge {
        stroke: #5eead4;
        stroke-width: 2;
    }
    .node {
        fill: #1e293b;
        stroke: #64748b;
        stroke-width: 1.5;
        stroke-dasharray: 3 2;
    }
    .node.hit {
        cursor: pointer;
        touch-action: manipulation;
    }
    .node.hit:focus {
        outline: none;
    }
    .node.hit:focus-visible {
        stroke: var(--game-accent-300);
        stroke-width: 3;
        stroke-dasharray: none;
    }
    .node.on-path {
        fill: color-mix(in srgb, #5eead4 35%, #0f172a);
        stroke: #5eead4;
        stroke-dasharray: none;
    }
    .node.sibling {
        fill: color-mix(in srgb, #fbbf24 30%, #0f172a);
        stroke: #fbbf24;
        stroke-dasharray: none;
    }
    .node-label {
        fill: #e2e8f0;
        font-size: 9px;
        pointer-events: none;
    }
    .verify-box {
        padding: 0.75rem 0.85rem;
        border-radius: 0.5rem;
        border: 1px solid #334155;
        background: #0f172a;
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
        font-size: 0.82rem;
    }
    .verify-box h4 {
        margin: 0;
        font-size: 0.86rem;
        color: var(--game-accent-200);
    }
    .verify-intro {
        margin: 0;
        color: #94a3b8;
        line-height: 1.4;
    }
    .verify-box ol {
        margin: 0;
        padding-left: 1.15rem;
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        color: #e2e8f0;
    }
    .verify-box li {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.4rem;
    }
    .verify-box code {
        color: #fde68a;
        font-size: 0.8rem;
    }
    .step-tag {
        font-size: 0.7rem;
        color: #64748b;
    }
    .verify-ok {
        margin: 0.15rem 0 0;
        color: #5eead4;
        font-weight: 600;
    }
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
</style>
