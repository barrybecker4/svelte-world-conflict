<script lang="ts">
    import {
        authPath,
        buildMerkleLayers,
        generateWotsKeys,
        merkleRoot,
        SeededRandom,
        signWots
    } from '#lib/core/index.js';
    import { DEMO_SEEDS } from './catalog/demoSeeds';
    import ExplainTip from './lab/ExplainTip.svelte';
    import PlotLegend from './lab/PlotLegend.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    const bits = 4;
    const leafCount = 8;
    const random = new SeededRandom(DEMO_SEEDS.merkle);
    const leafSecrets = Array.from({ length: leafCount }, () => generateWotsKeys(random, bits));
    const leaves = leafSecrets.map(pair => pair.publicKey.chainEnds[0]!);
    const layers = buildMerkleLayers(bits, leaves);
    const root = merkleRoot(bits, leaves);

    let selectedLeaf = $state(0);
    let path = $state(authPath(bits, leaves, 0));
    let status = $state('Click a leaf to sign and highlight its authentication path.');

    const width = 360;
    const height = 220;
    const legend = [
        { label: 'Selected leaf / path', color: '#5eead4' },
        { label: 'Auth-path sibling', color: '#fbbf24' },
        { label: 'Other node', color: '#64748b', pattern: 'dashed' as const }
    ];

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
        status = `Leaf ${index} signed (digits ${signature.digits.join(',')}). Auth path [${path.join(', ')}]. Root ${root}.`;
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

    <svg
        viewBox="0 0 {width} {height}"
        role="img"
        aria-label="Merkle tree with eight leaves"
        data-testid="merkle-tree-svg"
    >
        <text x="8" y="14" class="axis">Root ↑</text>
        <text x="8" y={height - 8} class="axis">Leaves (click to sign)</text>
        {#each layers as layer, level}
            {#each layer as value, index}
                {@const pos = nodePosition(level, index, layer.length)}
                {#if level < layers.length - 1}
                    {@const parentIndex = Math.floor(index / 2)}
                    {@const parent = nodePosition(level + 1, parentIndex, layers[level + 1]!.length)}
                    <line x1={pos.x} y1={pos.y} x2={parent.x} y2={parent.y} class="edge" />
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
    svg {
        width: 100%;
        max-width: 420px;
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
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
</style>
