<script lang="ts">
    import type { ResearchProjectDef, ResearchProjectId } from '#lib/game/constants/researchProjects.js';
    import { TECH_TREE_NODE_HEIGHT, TECH_TREE_NODE_WIDTH } from '#lib/game/ui/research/techTreeLayout.js';
    import type { TechNodeState } from '#lib/game/ui/research/techNodeState.js';

    interface Props {
        project: ResearchProjectDef;
        x: number;
        y: number;
        state: TechNodeState;
        progress: number;
        describedByTooltip: boolean;
        onSelect: (id: ResearchProjectId) => void;
        onHover: (id: ResearchProjectId) => void;
        onLeave: (id: ResearchProjectId) => void;
    }

    let { project, x, y, state, progress, describedByTooltip, onSelect, onHover, onLeave }: Props = $props();

    const clickable = $derived(state === 'available' || state === 'researching');
</script>

<button
    type="button"
    class="node"
    class:done={state === 'done'}
    class:researching={state === 'researching'}
    class:available={state === 'available'}
    class:locked={state === 'locked'}
    style="left:{x}px;top:{y}px;width:{TECH_TREE_NODE_WIDTH}px;min-height:{TECH_TREE_NODE_HEIGHT}px"
    aria-disabled={!clickable}
    aria-describedby={describedByTooltip ? 'tech-node-tooltip' : undefined}
    onclick={() => onSelect(project.id)}
    onmouseenter={() => onHover(project.id)}
    onmouseleave={() => onLeave(project.id)}
    onfocus={() => onHover(project.id)}
    onblur={() => onLeave(project.id)}
    data-testid="tech-node-{project.id}"
>
    <span class="node-name">{project.name}</span>
    {#if state === 'researching'}
        <span class="node-progress">{progress}%</span>
    {:else if state === 'available'}
        <span class="node-cost">{project.cost}</span>
    {:else if state === 'done'}
        <span class="node-cost">Done</span>
    {/if}
</button>

<style>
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
</style>
