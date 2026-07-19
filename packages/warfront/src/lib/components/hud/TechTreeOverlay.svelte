<script lang="ts">
    import {
        RESEARCH_PROJECTS,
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
            // Cancel on plants working this project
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
                <p class="sub">Land research — click an available node to assign a Research Plant</p>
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
                        <button
                            type="button"
                            class="node"
                            class:done={st === 'done'}
                            class:researching={st === 'researching'}
                            class:available={st === 'available'}
                            class:locked={st === 'locked'}
                            style="left:{node.x}px;top:{node.y}px;width:{TECH_TREE_NODE_WIDTH}px;min-height:{TECH_TREE_NODE_HEIGHT}px"
                            title={node.project.description}
                            disabled={st === 'locked' || st === 'done'}
                            onclick={() => handleNodeClick(node.project.id)}
                            data-testid="tech-node-{node.project.id}"
                        >
                            <span class="node-name">{node.project.name}</span>
                            {#if st === 'researching'}
                                <span class="node-progress">{progress}%</span>
                            {:else if st === 'available'}
                                <span class="node-cost">{node.project.cost}</span>
                            {/if}
                        </button>
                    {/each}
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
        opacity: 0.45;
        cursor: not-allowed;
    }
</style>
