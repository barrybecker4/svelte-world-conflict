<script lang="ts">
    import type { ResearchProjectId } from '#lib/game/constants/researchProjects.js';
    import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
    import { hasCompletedResearchPlant } from '#lib/game/research/researchPlant.js';
    import {
        effectiveResearchingIds,
        settlePendingResearch,
        techNodeState,
        type PendingResearchToggles
    } from '#lib/game/ui/research/techNodeState.js';
    import { calculateTechTreeLayout } from '#lib/game/ui/research/techTreeLayout.js';
    import { techTreeEdges } from '#lib/game/ui/research/techTreeEdges.js';
    import { researchTooltipContent } from '#lib/game/ui/research/researchTooltip.js';
    import { projectProgressPercent } from '#lib/game/ui/commandPanelModel.js';
    import TechTreeNode from './TechTreeNode.svelte';
    import TechNodeTooltip from './TechNodeTooltip.svelte';

    /** How long an un-echoed toggle is shown before falling back to server state. */
    const PENDING_TOGGLE_MS = 3000;
    const MARKER_DIM = 14;
    const MARKER_REF_X = 14;
    const MARKER_REF_Y = 4;

    interface Props {
        open: boolean;
        gameState: WarfrontState;
        localSlotIndex: number | null;
        onClose: () => void;
        onSetResearch: (projectId: ResearchProjectId, active: boolean) => void;
        onNeedPlant: () => void;
    }

    let { open, gameState, localSlotIndex, onClose, onSetResearch, onNeedPlant }: Props = $props();

    const layout = calculateTechTreeLayout();
    const edges = techTreeEdges(layout);
    const width = Math.max(...layout.map(n => n.x)) + 140;
    const height = Math.max(...layout.map(n => n.y)) + 80;

    const research = $derived(localSlotIndex !== null ? gameState.research[localSlotIndex] : undefined);
    const unlocked = $derived(research?.unlocked ?? []);

    let hoveredId = $state<ResearchProjectId | null>(null);

    let pending = $state.raw<PendingResearchToggles>({ start: new Set(), stop: new Set() });

    $effect(() => {
        const active = research?.active ?? [];
        const settled = settlePendingResearch(active, unlocked, pending);
        if (settled.start.size !== pending.start.size || settled.stop.size !== pending.stop.size) {
            pending = settled;
        }
    });

    const researchingIds = $derived(effectiveResearchingIds(research?.active ?? [], unlocked, pending));

    function markPending(id: ResearchProjectId, starting: boolean) {
        const start = new Set(pending.start);
        const stop = new Set(pending.stop);
        (starting ? stop : start).delete(id);
        (starting ? start : stop).add(id);
        pending = { start, stop };
        setTimeout(() => {
            const list = starting ? pending.start : pending.stop;
            if (!list.has(id)) return;
            const next = new Set(list);
            next.delete(id);
            pending = starting ? { start: next, stop: pending.stop } : { start: pending.start, stop: next };
        }, PENDING_TOGGLE_MS);
    }

    const hasResearchPlant = $derived(
        localSlotIndex !== null && hasCompletedResearchPlant(gameState, localSlotIndex)
    );

    const tooltip = $derived(hoveredId ? researchTooltipContent(hoveredId) : null);
    const tooltipNode = $derived(hoveredId ? layout.find(n => n.project.id === hoveredId) : null);

    function handleNodeClick(id: ResearchProjectId) {
        if (localSlotIndex === null) return;
        const state = techNodeState(unlocked, researchingIds, id);
        if (state === 'done' || state === 'locked') return;
        if (state === 'researching') {
            onSetResearch(id, false);
            markPending(id, false);
            return;
        }
        if (!hasResearchPlant) {
            onNeedPlant();
            return;
        }
        onSetResearch(id, true);
        markPending(id, true);
    }

    function onNodeHover(id: ResearchProjectId) {
        hoveredId = id;
    }

    function onNodeLeave(id: ResearchProjectId) {
        if (hoveredId === id) hoveredId = null;
    }

    function onKey(e: KeyboardEvent) {
        // Tab is owned by map keyboard toggle; Escape-only here avoids close-then-reopen.
        if (e.key === 'Escape') {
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
                <p class="sub">Land research — hover a node for details; click to start or pause. Capacity splits across active projects.</p>
                <button class="close-btn" type="button" onclick={onClose} data-testid="tech-tree-close">Close</button>
            </header>
            <div class="viewport" data-tech-tree-viewport>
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
                        {@const st = techNodeState(unlocked, researchingIds, node.project.id)}
                        <TechTreeNode
                            project={node.project}
                            x={node.x}
                            y={node.y}
                            state={st}
                            progress={projectProgressPercent(research, node.project.id)}
                            describedByTooltip={hoveredId === node.project.id}
                            onSelect={handleNodeClick}
                            onHover={onNodeHover}
                            onLeave={onNodeLeave}
                        />
                    {/each}
                    {#if tooltip && tooltipNode}
                        <TechNodeTooltip tooltip={tooltip} x={tooltipNode.x} y={tooltipNode.y} />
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
</style>
