<script lang="ts">
    import { TECH_TREE_NODE_HEIGHT } from '$lib/game/ui/research/techTreeLayout';
    import { clampTooltipPosition } from '$lib/game/ui/research/techNodeTooltipPosition';
    import type { ResearchTooltipContent } from '$lib/game/ui/research/researchTooltip';

    interface Props {
        tooltip: ResearchTooltipContent;
        x: number;
        y: number;
    }

    let { tooltip, x, y }: Props = $props();

    let tipEl = $state<HTMLElement | null>(null);
    let left = $state(x);
    let top = $state(y + TECH_TREE_NODE_HEIGHT / 2 + 8);

    $effect(() => {
        void tooltip;
        const nextLeft = x;
        const nextTop = y + TECH_TREE_NODE_HEIGHT / 2 + 8;
        left = nextLeft;
        top = nextTop;

        const node = tipEl;
        if (!node) return;

        const frame = requestAnimationFrame(() => {
            const tip = node.getBoundingClientRect();
            const clip = node.closest('[data-tech-tree-viewport]');
            const bounds = clip?.getBoundingClientRect() ?? {
                left: 0,
                right: window.innerWidth,
                top: 0,
                bottom: window.innerHeight
            };
            const clamped = clampTooltipPosition(nextLeft, nextTop, tip, bounds);
            left = clamped.leftPx;
            top = clamped.topPx;
        });

        return () => cancelAnimationFrame(frame);
    });
</script>

<div
    bind:this={tipEl}
    id="tech-node-tooltip"
    class="node-tooltip"
    role="tooltip"
    style="left:{left}px;top:{top}px"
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

<style>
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
