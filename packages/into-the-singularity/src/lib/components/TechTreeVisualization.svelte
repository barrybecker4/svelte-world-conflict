<script lang="ts">
    import type { Company } from '#lib/game/types.js';
    import type { MacroState } from '#lib/game/types.js';
    import {
        TECH_MILESTONES,
        calculateTechTreeLayout,
        getMilestoneUnlockStatus,
        getMilestoneProgress,
        getMilestonesByCategory
    } from '#lib/game/techTree/techTree.js';
    import type { TechMilestone } from '#lib/game/techTree/techTree.js';
    import { techCategoryAccentHex } from '#lib/game/techTree/techCategoryAccentHex.js';
    import TechMilestoneNode from './TechMilestoneNode.svelte';
    import { ZoomIn, ZoomOut } from 'lucide-svelte';

    const EDGE_STOP_OPACITY = 0.55;
    const EDGE_MARKER_OPACITY = 0.95;
    /**
     * Half-extents of the axis-aligned card around each layout center (180px border-box width,
     * translate(-50%,-50%)). Must match the actual rendered card dimensions.
     */
    const NODE_CARD_HALF_W = 90;
    const NODE_CARD_HALF_H = 58;
    /** Nudge line start slightly past the source outline into the gap (toward destination). */
    const EDGE_SOURCE_OUTSET_PX = 0;
    /** Nudge destination end slightly inward so the arrow tip sits exactly on the visible border. */
    const EDGE_DEST_INSET_PX = 0;
    const MARKER_DIM = 14;
    /** Tip of the marker polygon (at 14,4) aligns with the path end — arrow meets the destination card edge. */
    const MARKER_REF_X = 14;
    const MARKER_REF_Y = 4;

    interface Props {
        company: Company;
        macro: MacroState;
        /** Section heading shown with filters on one row (Research page). */
        panelTitle?: string;
        /** Authoritative global progress per milestone (from `gameState.techMilestones`). When set, bars use this instead of the module catalog so the UI matches saves/ticks and stays reactive. */
        gameTechMilestones?: TechMilestone[] | null;
        /** For global pacing hints on tooltips (matches `advanceGlobalTech`). */
        gameDate?: Date;
        simulationDayIndex?: number;
        onSetRDFocus?: (milestoneId: string) => void;
    }

    let {
        company,
        macro,
        panelTitle = 'Global Tech Progress',
        gameTechMilestones,
        gameDate,
        simulationDayIndex,
        onSetRDFocus
    }: Props = $props();

    const globalProgressByMilestoneId = $derived.by(() => {
        const list = gameTechMilestones;
        if (!list?.length) return undefined as ReadonlyMap<string, number> | undefined;
        return new Map(list.map(m => [m.id, m.globalProgress]));
    });

    /**
     * Distance from rect center to boundary along unit direction (ux,uy) — same for source and dest
     * when both cards use the same half-extents. Always use this instead of Liang–Barsky on the
     * destination rect: if the source center lies inside the dest AABB, LB sets u1=0 and the
     * “destination” endpoint collapses near the source (huge gaps).
     */
    function distanceCenterToCardBoundaryAlongUnit(ux: number, uy: number): number {
        const ax = Math.abs(ux);
        const ay = Math.abs(uy);
        const sx = ax < 1e-9 ? Infinity : NODE_CARD_HALF_W / ax;
        const sy = ay < 1e-9 ? Infinity : NODE_CARD_HALF_H / ay;
        return Math.min(sx, sy);
    }

    /**
     * Edge from exit point on the source outline (toward dest) to entry point on the dest outline
     * (toward dest), along the line between layout centers.
     */
    function clipEdgeBetweenAnchoredCards(
        from: { x: number; y: number },
        to: { x: number; y: number }
    ): { from: { x: number; y: number }; to: { x: number; y: number } } {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const len = Math.hypot(dx, dy);
        if (len < 1e-6) {
            return { from: { ...from }, to: { ...to } };
        }
        const ux = dx / len;
        const uy = dy / len;
        const s = distanceCenterToCardBoundaryAlongUnit(ux, uy);

        const pStart = {
            x: from.x + ux * (s + EDGE_SOURCE_OUTSET_PX),
            y: from.y + uy * (s + EDGE_SOURCE_OUTSET_PX)
        };
        const sEnd = Math.max(0, s - EDGE_DEST_INSET_PX);
        const pEnd = {
            x: to.x - ux * sEnd,
            y: to.y - uy * sEnd
        };

        const projStart = (pStart.x - from.x) * ux + (pStart.y - from.y) * uy;
        const projEnd = (pEnd.x - from.x) * ux + (pEnd.y - from.y) * uy;
        if (projStart >= projEnd - 1e-2) {
            const mid = len * 0.45;
            return {
                from: { x: from.x + ux * mid * 0.5, y: from.y + uy * mid * 0.5 },
                to: { x: to.x - ux * mid * 0.5, y: to.y - uy * mid * 0.5 }
            };
        }

        const backLen = Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y);
        if (backLen < 8) {
            const mid = len / 2;
            return {
                from: { x: from.x + ux * mid * 0.5, y: from.y + uy * mid * 0.5 },
                to: { x: to.x - ux * mid * 0.5, y: to.y - uy * mid * 0.5 }
            };
        }
        return { from: pStart, to: pEnd };
    }

    function milestoneForUi(base: TechMilestone): TechMilestone {
        const lookup = globalProgressByMilestoneId;
        if (!lookup) return base;
        const g = lookup.get(base.id);
        return g === undefined ? base : { ...base, globalProgress: g };
    }

    const layout = $derived(calculateTechTreeLayout(TECH_MILESTONES));
    const milestonesByCategory = $derived(getMilestonesByCategory());

    // Calculate SVG dimensions with padding
    const paddingX = 150;
    const paddingY = 150;
    const maxX = $derived(Math.max(...layout.map(n => n.x), 0) + paddingX);
    const maxY = $derived(Math.max(...layout.map(n => n.y), 0) + paddingY);
    const svgWidth = $derived(Math.max(1200, maxX));
    const svgHeight = $derived(Math.max(800, maxY));

    const connections = $derived.by(() => {
        const conns: Array<{
            edgeKey: string;
            fromId: string;
            toId: string;
            from: { x: number; y: number };
            to: { x: number; y: number };
            fromCategory: string;
            toCategory: string;
        }> = [];
        const nodePositions = new Map<string, { x: number; y: number }>();
        const milestoneById = new Map<string, TechMilestone>();
        for (const node of layout) {
            nodePositions.set(node.milestone.id, { x: node.x, y: node.y });
            milestoneById.set(node.milestone.id, node.milestone);
        }
        for (const node of layout) {
            for (const prereqId of node.milestone.prerequisites) {
                const prereqPos = nodePositions.get(prereqId);
                const prereqMilestone = milestoneById.get(prereqId);
                if (prereqPos && prereqMilestone) {
                    conns.push({
                        edgeKey: `${prereqId}-${node.milestone.id}`,
                        fromId: prereqId,
                        toId: node.milestone.id,
                        from: prereqPos,
                        to: { x: node.x, y: node.y },
                        fromCategory: prereqMilestone.category,
                        toCategory: node.milestone.category
                    });
                }
            }
        }
        return conns;
    });

    // Filter controls (use 'all' so <select> shows option labels; null leaves the control blank)
    let selectedCategory = $state('all');
    let selectedStatus = $state('all');

    const categories = $derived(Array.from(milestonesByCategory.keys()));

    const filteredLayout = $derived.by(() => {
        const lookup = globalProgressByMilestoneId;
        let filtered = layout;
        if (selectedCategory && selectedCategory !== 'all') {
            filtered = filtered.filter(n => n.milestone.category === selectedCategory);
        }
        filtered = filtered.filter(n => {
            const g = lookup?.get(n.milestone.id);
            const m = g !== undefined ? { ...n.milestone, globalProgress: g } : n.milestone;
            const status = getMilestoneUnlockStatus(m, company, macro);
            if (selectedStatus && selectedStatus !== 'all') {
                return status === selectedStatus;
            }
            // Keep unreached, right-side milestones mysterious in default view.
            return status !== 'locked';
        });
        return filtered;
    });

    const visibleNodeIds = $derived.by(() => new Set(filteredLayout.map(n => n.milestone.id)));

    const filteredConnections = $derived.by(() => {
        const visible = visibleNodeIds;
        return connections.filter(conn => visible.has(conn.fromId) && visible.has(conn.toId));
    });

    const connectionsDraw = $derived.by(() =>
        filteredConnections.map(c => ({
            ...c,
            seg: clipEdgeBetweenAnchoredCards(c.from, c.to)
        }))
    );

    // Zoom and pan
    let zoom = $state(1);
    let panX = $state(0);
    let panY = $state(0);
    let isDragging = $state(false);
    let dragStart = $state({ x: 0, y: 0 });

    function handleWheel(event: WheelEvent) {
        event.preventDefault();
        const delta = event.deltaY > 0 ? 0.9 : 1.1;
        zoom = Math.max(0.5, Math.min(2, zoom * delta));
    }

    function handleMouseDown(event: MouseEvent) {
        if (event.button === 0) {
            const target = event.target as HTMLElement;
            if (target.closest('.tech-milestone-node')) {
                return;
            }
            isDragging = true;
            dragStart = { x: event.clientX - panX, y: event.clientY - panY };
        }
    }

    function handleMouseMove(event: MouseEvent) {
        if (isDragging) {
            panX = event.clientX - dragStart.x;
            panY = event.clientY - dragStart.y;
        }
    }

    function handleMouseUp() {
        isDragging = false;
    }

    function resetView() {
        zoom = 1;
        panX = 0;
        panY = 0;
    }

    function zoomIn() {
        zoom = Math.max(0.5, Math.min(2, zoom * 1.1));
    }

    function zoomOut() {
        zoom = Math.max(0.5, Math.min(2, zoom * 0.9));
    }

    let tooltipOpenCount = $state(0);
    let tooltipCloseTimeout: ReturnType<typeof setTimeout> | null = null;

    function onNodeTooltipOpen() {
        if (tooltipCloseTimeout) {
            clearTimeout(tooltipCloseTimeout);
            tooltipCloseTimeout = null;
        }
        tooltipOpenCount++;
    }

    function onNodeTooltipClose() {
        tooltipCloseTimeout = setTimeout(() => {
            tooltipCloseTimeout = null;
            tooltipOpenCount = Math.max(0, tooltipOpenCount - 1);
        }, 350);
    }
</script>

<div class="tech-tree-container relative flex h-full min-h-0 w-full flex-col overflow-hidden rounded-lg bg-gray-900">
    <div class="z-20 flex flex-shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-3 pt-3 pb-2">
        <h3 class="shrink-0 text-lg font-semibold">{panelTitle}</h3>
        <div class="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">
            <span class="shrink-0 text-xs whitespace-nowrap text-gray-400">
                Global Milestones Achieved: {macro.achievedMilestones.length}
            </span>
            <select bind:value={selectedCategory} class="rounded border border-gray-700 bg-gray-800 px-3 py-1 text-sm">
                <option value="all">All Categories</option>
                {#each categories as category}
                    <option value={category}>{category}</option>
                {/each}
            </select>

            <select bind:value={selectedStatus} class="rounded border border-gray-700 bg-gray-800 px-3 py-1 text-sm">
                <option value="all">All Status</option>
                <option value="unlocked">Unlocked</option>
                <option value="in_progress">In Progress</option>
                <option value="available">Available</option>
                <option value="locked">Locked</option>
            </select>

            <button
                onclick={resetView}
                class="rounded border border-gray-700 bg-gray-800 px-3 py-1 text-sm hover:bg-gray-700"
            >
                Reset View
            </button>

            <div class="flex items-center gap-1 overflow-hidden rounded border border-gray-700">
                <button
                    onclick={zoomOut}
                    class="flex items-center justify-center bg-gray-800 px-2 py-1 text-sm hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={zoom <= 0.5}
                    title="Zoom Out"
                >
                    <ZoomOut size={16} />
                </button>
                <button
                    onclick={zoomIn}
                    class="flex items-center justify-center bg-gray-800 px-2 py-1 text-sm hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={zoom >= 2}
                    title="Zoom In"
                >
                    <ZoomIn size={16} />
                </button>
            </div>
        </div>
    </div>

    <div class="relative flex h-0 min-h-0 flex-1 flex-col">
        <!-- Legend + zoom hint: bottom-left (avoids top-right overlap with late-tree cards) -->
        <div
            class="pointer-events-none absolute bottom-4 left-4 z-10 flex max-w-[min(100%,18rem)] flex-col items-start gap-2"
        >
            <div class="pointer-events-auto rounded border border-gray-700 bg-gray-800/90 p-3 text-xs shadow-lg">
                <div class="mb-2 font-semibold">Status</div>
                <div class="space-y-1">
                    <div class="flex items-center gap-2">
                        <div class="h-4 w-4 rounded border-2 border-purple-500/50 bg-purple-500/20"></div>
                        <span>Unlocked</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <div class="h-4 w-4 rounded border-2 border-purple-500/50 bg-purple-500/20 opacity-90"></div>
                        <span>In Progress</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <div
                            class="h-4 w-4 rounded border-2 border-purple-500/50 bg-purple-500/20 opacity-70 grayscale-[30%]"
                        ></div>
                        <span>Available</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <div
                            class="h-4 w-4 rounded border-2 border-gray-500/50 bg-gray-500/20 opacity-40 grayscale-100"
                        ></div>
                        <span>Locked</span>
                    </div>
                </div>
            </div>
            <p class="text-xs text-gray-400 drop-shadow-sm">
                Zoom: {Math.round(zoom * 100)}% | Scroll to zoom, drag to pan
            </p>
        </div>

        <!-- Scrollable Container (flex child, not absolute — Edge needs a bounded flex height for overflow) -->
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <div
            class="min-h-0 flex-1 overflow-auto {tooltipOpenCount > 0 ? 'z-20' : 'z-0'}"
            onwheel={handleWheel}
            onmousedown={handleMouseDown}
            onmousemove={handleMouseMove}
            onmouseup={handleMouseUp}
            onmouseleave={handleMouseUp}
            role="application"
            aria-label="Tech tree visualization"
        >
            <!-- Wrapper to set scrollable area size (accounts for zoom) -->
            <div class="relative" style="width: {svgWidth * zoom}px; height: {svgHeight * zoom}px;">
                <!-- Transform Container (zoom and pan applied here) -->
                <div
                    class="absolute"
                    style="transform: translate({panX}px, {panY}px) scale({zoom}); transform-origin: 0 0; width: {svgWidth}px; height: {svgHeight}px;"
                >
                    <!-- Dedicated stacking context -->
                    <div class="relative" style="width: {svgWidth}px; height: {svgHeight}px;">
                        <!-- SVG Container for connections (behind nodes) -->
                        <svg
                            class="pointer-events-none absolute inset-0 z-0 h-full w-full overflow-visible"
                            style="width: {svgWidth}px; height: {svgHeight}px;"
                        >
                            <defs>
                                {#each connectionsDraw as conn (conn.edgeKey)}
                                    {@const seg = conn.seg}
                                    {@const fromHex = techCategoryAccentHex(conn.fromCategory)}
                                    {@const toHex = techCategoryAccentHex(conn.toCategory)}
                                    {@const gradId = `tech-edge-grad-${conn.edgeKey}`}
                                    {@const markerId = `tech-edge-arrow-${conn.edgeKey}`}
                                    <linearGradient
                                        id={gradId}
                                        gradientUnits="userSpaceOnUse"
                                        x1={seg.from.x}
                                        y1={seg.from.y}
                                        x2={seg.to.x}
                                        y2={seg.to.y}
                                    >
                                        <stop offset="0%" stop-color={fromHex} stop-opacity={EDGE_STOP_OPACITY} />
                                        <stop offset="100%" stop-color={toHex} stop-opacity={EDGE_STOP_OPACITY} />
                                    </linearGradient>
                                    <marker
                                        id={markerId}
                                        markerUnits="userSpaceOnUse"
                                        markerWidth={MARKER_DIM}
                                        markerHeight={MARKER_DIM}
                                        refX={MARKER_REF_X}
                                        refY={MARKER_REF_Y}
                                        orient="auto"
                                    >
                                        <polygon
                                            points="0 0, 14 4, 0 8"
                                            fill={toHex}
                                            fill-opacity={EDGE_MARKER_OPACITY}
                                        />
                                    </marker>
                                {/each}
                            </defs>
                            {#each connectionsDraw as conn (conn.edgeKey)}
                                {@const seg = conn.seg}
                                {@const gradId = `tech-edge-grad-${conn.edgeKey}`}
                                {@const markerId = `tech-edge-arrow-${conn.edgeKey}`}
                                <line
                                    x1={seg.from.x}
                                    y1={seg.from.y}
                                    x2={seg.to.x}
                                    y2={seg.to.y}
                                    stroke="url(#{gradId})"
                                    stroke-width="2"
                                    marker-end="url(#{markerId})"
                                />
                            {/each}
                        </svg>

                        <!-- Nodes Container (on top of lines) -->
                        <div class="absolute inset-0 z-10" style="width: {svgWidth}px; height: {svgHeight}px;">
                            {#each filteredLayout as node}
                                {@const milestone = milestoneForUi(node.milestone)}
                                {@const status = getMilestoneUnlockStatus(milestone, company, macro)}
                                {@const progress = getMilestoneProgress(milestone, company, macro)}
                                {@const isCompanyUnlocked = company.techState.unlockedMilestones.includes(
                                    node.milestone.id
                                )}
                                {@const isGlobalUnlocked = macro.achievedMilestones.includes(node.milestone.id)}

                                <TechMilestoneNode
                                    {milestone}
                                    unlockStatus={status}
                                    {progress}
                                    {isCompanyUnlocked}
                                    {isGlobalUnlocked}
                                    isFocused={company.techState.rdFocus === node.milestone.id}
                                    x={node.x}
                                    y={node.y}
                                    {macro}
                                    {gameDate}
                                    {simulationDayIndex}
                                    {onSetRDFocus}
                                    onTooltipOpen={onNodeTooltipOpen}
                                    onTooltipClose={onNodeTooltipClose}
                                />
                            {/each}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>

<style>
    /* Tech tree container uses full available height from parent */
</style>
