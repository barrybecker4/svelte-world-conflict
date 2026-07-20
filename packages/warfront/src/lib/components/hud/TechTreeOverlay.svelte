<script lang="ts">
    import {
        canStartResearch,
        hasResearch,
        type ResearchProjectId
    } from '$lib/game/constants/researchProjects';
    import type { WarfrontState } from '$lib/game/entities/gameTypes';
    import {
        TECH_TREE_NODE_HEIGHT,
        TECH_TREE_NODE_WIDTH,
        calculateTechTreeLayout,
        techTreeEdges
    } from '$lib/game/research/techTreeLayout';
    import { pickResearchPlantForProject } from '$lib/game/research/pickResearchPlant';
    import { researchTooltipContent } from '$lib/game/research/researchTooltip';
    import { projectProgressPercent } from '$lib/game/ui/commandPanelModel';

    const MARKER_DIM = 14;
    const MARKER_REF_X = 14;
    const MARKER_REF_Y = 4;

    interface Props {
        open: boolean;
        gameState: WarfrontState;
        localSlotIndex: number | null;
        selectedStructureId: string | null;
        onClose: () => void;
        onSetResearch: (structureId: string, projectId: ResearchProjectId | null) => void;
        onNeedPlant: () => void;
    }

    let {
        open,
        gameState,
        localSlotIndex,
        selectedStructureId,
        onClose,
        onSetResearch,
        onNeedPlant
    }: Props = $props();

    const layout = calculateTechTreeLayout();
    const edges = techTreeEdges(layout);
    const width = Math.max(...layout.map(n => n.x)) + 140;
    const height = Math.max(...layout.map(n => n.y)) + 80;

    const research = $derived(localSlotIndex !== null ? gameState.research[localSlotIndex] : undefined);
    const unlocked = $derived(research?.unlocked ?? []);

    let hoveredId = $state<ResearchProjectId | null>(null);

    const researchingIds = $derived.by(() => {
        const ids = new Set<ResearchProjectId>();
        if (localSlotIndex === null) return ids;
        for (const s of Object.values(gameState.structures)) {
            if (s.owner === localSlotIndex && s.researchProjectId) {
                ids.add(s.researchProjectId);
            }
        }
        return ids;
    });

    const tooltip = $derived(hoveredId ? researchTooltipContent(hoveredId) : null);
    const tooltipNode = $derived(hoveredId ? layout.find(n => n.project.id === hoveredId) : null);

    function nodeState(id: ResearchProjectId): 'done' | 'researching' | 'available' | 'locked' {
        if (hasResearch(unlocked, id)) return 'done';
        if (researchingIds.has(id)) return 'researching';
        if (canStartResearch(unlocked, id)) return 'available';
        return 'locked';
    }

    function handleNodeClick(id: ResearchProjectId) {
        if (localSlotIndex === null) return;
        const state = nodeState(id);
        if (state === 'done' || state === 'locked') return;
        if (state === 'researching') {
            for (const s of Object.values(gameState.structures)) {
                if (s.owner === localSlotIndex && s.researchProjectId === id) {
                    onSetResearch(s.id, null);
                }
            }
            return;
        }
        const pick = pickResearchPlantForProject(gameState, localSlotIndex, id, selectedStructureId);
        if ('reason' in pick) {
            onNeedPlant();
            return;
        }
        onSetResearch(pick.structureId, id);
    }

    function onKey(e: KeyboardEvent) {
        if (e.key === 'Escape' || e.key === 'Tab') {
            e.preventDefault();
            onClose();
        }
    }
</script>

{#if open}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div
        class="overlay"
        role="dialog"
        aria-modal="true"
        aria-label="Tech tree"
        tabindex="-1"
        data-testid="tech-tree-overlay"
        onkeydown={onKey}
    >
        <div class="panel">
            <header class="header">
                <h2>Tech Tree</h2>
                <p class="sub">Land research — hover a node for details; click available to assign a Research Plant</p>
                <button class="close-btn" type="button" onclick={onClose} data-testid="tech-tree-close">Close</button>
            </header>
            <div class="viewport">
                <svg class="edges" width={width} height={height} aria-hidden="true">
                    <defs>
                        <marker
                            id="tech-edge-arrow"
                            markerUnits="userSpaceOnUse"
                            markerWidth={MARKER_DIM}
                            markerHeight={MARKER_DIM}
                            refX={MARKER_REF_X}
                            refY={MARKER_REF_Y}
                            orient="auto"
                        >
                            <polygon points="0 0, 14 4, 0 8" fill="#475569" fill-opacity="0.95" />
                        </marker>
                    </defs>
                    {#each edges as edge (edge.fromId + '>' + edge.toId)}
                        <line
                            x1={edge.fromX}
                            y1={edge.fromY}
                            x2={edge.toX}
                            y2={edge.toY}
                            class="edge"
                            marker-end="url(#tech-edge-arrow)"
                        />
                    {/each}
                </svg>
                <div class="nodes" style="width:{width}px;height:{height}px">
                    {#each layout as node (node.project.id)}
                        {@const st = nodeState(node.project.id)}
                        {@const progress = projectProgressPercent(research, node.project.id)}
                        {@const clickable = st === 'available' || st === 'researching'}
                        <button
                            type="button"
                            class="node"
                            class:done={st === 'done'}
                            class:researching={st === 'researching'}
                            class:available={st === 'available'}
                            class:locked={st === 'locked'}
                            style="left:{node.x}px;top:{node.y}px;width:{TECH_TREE_NODE_WIDTH}px;min-height:{TECH_TREE_NODE_HEIGHT}px"
                            aria-disabled={!clickable}
                            aria-describedby={hoveredId === node.project.id ? 'tech-node-tooltip' : undefined}
                            onclick={() => handleNodeClick(node.project.id)}
                            onmouseenter={() => {
                                hoveredId = node.project.id;
                            }}
                            onmouseleave={() => {
                                if (hoveredId === node.project.id) hoveredId = null;
                            }}
                            onfocus={() => {
                                hoveredId = node.project.id;
                            }}
                            onblur={() => {
                                if (hoveredId === node.project.id) hoveredId = null;
                            }}
                            data-testid="tech-node-{node.project.id}"
                        >
                            <span class="node-name">{node.project.name}</span>
                            {#if st === 'researching'}
                                <span class="node-progress">{progress}%</span>
                            {:else if st === 'available'}
                                <span class="node-cost">{node.project.cost}</span>
                            {:else if st === 'done'}
                                <span class="node-cost">Done</span>
                            {/if}
                        </button>
                    {/each}
                    {#if tooltip && tooltipNode}
                        <div
                            id="tech-node-tooltip"
                            class="node-tooltip"
                            role="tooltip"
                            style="left:{tooltipNode.x}px;top:{tooltipNode.y + TECH_TREE_NODE_HEIGHT / 2 + 8}px"
                            data-testid="tech-node-tooltip"
                        >
                            <p class="tip-title">{tooltip.title}</p>
                            <p class="tip-desc">{tooltip.description}</p>
                            <p class="tip-meta">{tooltip.costLine}</p>
                            {#if tooltip.prereqLine}
                                <p class="tip-meta">{tooltip.prereqLine}</p>
                            {/if}
                            {#each tooltip.stats as line}
                                <p class="tip-stat">{line}</p>
                            {/each}
                            {#if tooltip.pros}
                                <p class="tip-pro"><span>Pros:</span> {tooltip.pros}</p>
                            {/if}
                            {#if tooltip.cons}
                                <p class="tip-con"><span>Cons:</span> {tooltip.cons}</p>
                            {/if}
                        </div>
                    {/if}
                </div>
            </div>
        </div>
    </div>
{/if}

<style>
    .overlay {
        position: absolute;
        inset: 0;
        z-index: 40;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(4, 8, 16, 0.72);
        pointer-events: auto;
    }
    .panel {
        width: min(960px, 94vw);
        max-height: min(78vh, 720px);
        display: flex;
        flex-direction: column;
        background: rgba(12, 18, 28, 0.96);
        border: 1px solid #334155;
        border-radius: 12px;
        box-shadow: 0 16px 48px rgba(0, 0, 0, 0.45);
        overflow: hidden;
    }
    .header {
        display: grid;
        grid-template-columns: 1fr auto;
        grid-template-rows: auto auto;
        gap: 0.15rem 1rem;
        padding: 0.75rem 1rem;
        border-bottom: 1px solid #1e293b;
        align-items: center;
    }
    h2 {
        margin: 0;
        font-size: 1.05rem;
        color: #e2e8f0;
        grid-column: 1;
    }
    .sub {
        margin: 0;
        font-size: 0.72rem;
        color: #94a3b8;
        grid-column: 1;
    }
    .close-btn {
        grid-row: 1 / span 2;
        grid-column: 2;
        align-self: center;
        padding: 0.35rem 0.7rem;
        border-radius: 6px;
        border: 1px solid #475569;
        background: #1e293b;
        color: #e2e8f0;
        cursor: pointer;
        font-size: 0.8rem;
    }
    .close-btn:hover {
        border-color: #64748b;
    }
    .viewport {
        position: relative;
        overflow: auto;
        flex: 1;
        padding: 0.5rem;
    }
    .edges {
        position: absolute;
        left: 0.5rem;
        top: 0.5rem;
        z-index: 0;
        pointer-events: none;
        overflow: visible;
    }
    .edge {
        stroke: #475569;
        stroke-width: 2;
        opacity: 0.75;
    }
    .nodes {
        position: relative;
        z-index: 1;
    }
    .node {
        position: absolute;
        transform: translate(-50%, -50%);
        padding: 0.35rem 0.45rem;
        border-radius: 8px;
        border: 1px solid #334155;
        background: #0f172a;
        color: #cbd5e1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.15rem;
        cursor: pointer;
        font-size: 0.72rem;
        text-align: center;
    }
    .node-name {
        font-weight: 600;
        line-height: 1.2;
    }
    .node-progress,
    .node-cost {
        font-size: 0.65rem;
        font-variant-numeric: tabular-nums;
        color: #94a3b8;
    }
    .node.done {
        background: rgba(202, 138, 4, 0.25);
        border-color: #ca8a04;
        color: #fde68a;
        cursor: default;
    }
    .node.available {
        background: rgba(22, 163, 74, 0.2);
        border-color: #22c55e;
        color: #bbf7d0;
    }
    .node.researching {
        background: rgba(37, 99, 235, 0.25);
        border-color: #3b82f6;
        color: #bfdbfe;
    }
    .node.locked {
        opacity: 0.55;
        cursor: help;
    }
    .node[aria-disabled='true'] {
        pointer-events: auto;
    }
    .node-tooltip {
        position: absolute;
        z-index: 5;
        transform: translateX(-50%);
        width: min(280px, 70vw);
        padding: 0.55rem 0.65rem;
        border-radius: 8px;
        border: 1px solid #475569;
        background: rgba(15, 23, 42, 0.97);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
        pointer-events: none;
        text-align: left;
    }
    .tip-title {
        margin: 0 0 0.25rem;
        font-size: 0.8rem;
        font-weight: 700;
        color: #f1f5f9;
    }
    .tip-desc {
        margin: 0 0 0.35rem;
        font-size: 0.7rem;
        line-height: 1.35;
        color: #cbd5e1;
    }
    .tip-meta {
        margin: 0 0 0.2rem;
        font-size: 0.65rem;
        color: #94a3b8;
    }
    .tip-stat {
        margin: 0.15rem 0 0;
        font-size: 0.65rem;
        color: #a5b4fc;
        font-variant-numeric: tabular-nums;
    }
    .tip-pro,
    .tip-con {
        margin: 0.35rem 0 0;
        font-size: 0.65rem;
        line-height: 1.3;
        color: #e2e8f0;
    }
    .tip-pro span {
        color: #86efac;
        font-weight: 600;
    }
    .tip-con span {
        color: #fca5a5;
        font-weight: 600;
    }
</style>
