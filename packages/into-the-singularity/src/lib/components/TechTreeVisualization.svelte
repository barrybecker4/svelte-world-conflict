<script lang="ts">
    import type { Company } from '$lib/game/types';
    import type { MacroState } from '$lib/game/types';
    import {
        TECH_MILESTONES,
        calculateTechTreeLayout,
        getMilestoneUnlockStatus,
        getMilestoneProgress,
        getMilestonesByCategory,
    } from '$lib/game/techTree/techTree';
    import type { TechMilestone } from '$lib/game/techTree/techTree';
    import TechMilestoneNode from './TechMilestoneNode.svelte';
    import { ZoomIn, ZoomOut } from 'lucide-svelte';
    
    interface Props {
        company: Company;
        macro: MacroState;
        /** Authoritative global progress per milestone (from `gameState.techMilestones`). When set, bars use this instead of the module catalog so the UI matches saves/ticks and stays reactive. */
        gameTechMilestones?: TechMilestone[] | null;
        /** For global pacing hints on tooltips (matches `advanceGlobalTech`). */
        gameDate?: Date;
        simulationDayIndex?: number;
        onSetRDFocus?: (milestoneId: string) => void;
    }
    
    let { company, macro, gameTechMilestones, gameDate, simulationDayIndex, onSetRDFocus }: Props = $props();

    const globalProgressByMilestoneId = $derived.by(() => {
        const list = gameTechMilestones;
        if (!list?.length) return undefined as ReadonlyMap<string, number> | undefined;
        return new Map(list.map((m) => [m.id, m.globalProgress]));
    });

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
        const conns: Array<{ from: { x: number; y: number }; to: { x: number; y: number } }> = [];
        const nodePositions = new Map<string, { x: number; y: number }>();
        for (const node of layout) {
            nodePositions.set(node.milestone.id, { x: node.x, y: node.y });
        }
        for (const node of layout) {
            for (const prereqId of node.milestone.prerequisites) {
                const prereqPos = nodePositions.get(prereqId);
                if (prereqPos) {
                    conns.push({
                        from: prereqPos,
                        to: { x: node.x, y: node.y }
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
            filtered = filtered.filter((n) => n.milestone.category === selectedCategory);
        }
        if (selectedStatus && selectedStatus !== 'all') {
            filtered = filtered.filter((n) => {
                const g = lookup?.get(n.milestone.id);
                const m = g !== undefined ? { ...n.milestone, globalProgress: g } : n.milestone;
                const status = getMilestoneUnlockStatus(m, company, macro);
                return status === selectedStatus;
            });
        }
        return filtered;
    });
    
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

<div class="tech-tree-container relative w-full h-full bg-gray-900 rounded-lg overflow-hidden">
    <!-- Controls -->
    <div class="absolute top-4 left-4 z-10 flex gap-2 flex-wrap">
        <select
            bind:value={selectedCategory}
            class="px-3 py-1 bg-gray-800 border border-gray-700 rounded text-sm"
        >
            <option value="all">All Categories</option>
            {#each categories as category}
                <option value={category}>{category}</option>
            {/each}
        </select>
        
        <select
            bind:value={selectedStatus}
            class="px-3 py-1 bg-gray-800 border border-gray-700 rounded text-sm"
        >
            <option value="all">All Status</option>
            <option value="unlocked">Unlocked</option>
            <option value="in_progress">In Progress</option>
            <option value="available">Available</option>
            <option value="locked">Locked</option>
        </select>
        
        <button
            onclick={resetView}
            class="px-3 py-1 bg-gray-800 border border-gray-700 rounded text-sm hover:bg-gray-700"
        >
            Reset View
        </button>
        
        <!-- Zoom Controls -->
        <div class="flex items-center gap-1 border border-gray-700 rounded overflow-hidden">
            <button
                onclick={zoomOut}
                class="px-2 py-1 bg-gray-800 hover:bg-gray-700 text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                disabled={zoom <= 0.5}
                title="Zoom Out"
            >
                <ZoomOut size={16} />
            </button>
            <button
                onclick={zoomIn}
                class="px-2 py-1 bg-gray-800 hover:bg-gray-700 text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                disabled={zoom >= 2}
                title="Zoom In"
            >
                <ZoomIn size={16} />
            </button>
        </div>
    </div>
    
    <!-- Legend -->
    <div class="absolute top-4 right-4 z-10 bg-gray-800/90 border border-gray-700 rounded p-3 text-xs">
        <div class="font-semibold mb-2">Status</div>
        <div class="space-y-1">
            <div class="flex items-center gap-2">
                <div class="w-4 h-4 bg-purple-500/20 border-2 border-purple-500/50 rounded"></div>
                <span>Unlocked</span>
            </div>
            <div class="flex items-center gap-2">
                <div class="w-4 h-4 bg-purple-500/20 border-2 border-purple-500/50 rounded opacity-90"></div>
                <span>In Progress</span>
            </div>
            <div class="flex items-center gap-2">
                <div class="w-4 h-4 bg-purple-500/20 border-2 border-purple-500/50 rounded opacity-70 grayscale-[30%]"></div>
                <span>Available</span>
            </div>
            <div class="flex items-center gap-2">
                <div class="w-4 h-4 bg-gray-500/20 border-2 border-gray-500/50 rounded opacity-40 grayscale-100"></div>
                <span>Locked</span>
            </div>
        </div>
    </div>
    
    <!-- Scrollable Container (scrollbars stay normal size); z-20 when tooltip open so tooltip appears above controls -->
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div
        class="absolute inset-0 overflow-auto {tooltipOpenCount > 0 ? 'z-20' : 'z-0'}"
        onwheel={handleWheel}
        onmousedown={handleMouseDown}
        onmousemove={handleMouseMove}
        onmouseup={handleMouseUp}
        onmouseleave={handleMouseUp}
        role="application"
        aria-label="Tech tree visualization"
    >
        <!-- Wrapper to set scrollable area size (accounts for zoom) -->
        <div
            class="relative"
            style="width: {svgWidth * zoom}px; height: {svgHeight * zoom}px;"
        >
            <!-- Transform Container (zoom and pan applied here) -->
            <div
                class="absolute"
                style="transform: translate({panX}px, {panY}px) scale({zoom}); transform-origin: 0 0; width: {svgWidth}px; height: {svgHeight}px;"
            >
                <!-- Dedicated stacking context -->
                <div class="relative" style="width: {svgWidth}px; height: {svgHeight}px;">
                    <!-- SVG Container for connections (behind nodes) -->
                    <svg
                        class="absolute inset-0 w-full h-full pointer-events-none z-0"
                        style="width: {svgWidth}px; height: {svgHeight}px;"
                    >
                    {#each connections as conn}
                        <line
                            x1={conn.from.x}
                            y1={conn.from.y}
                            x2={conn.to.x}
                            y2={conn.to.y}
                            stroke="rgba(100, 100, 100, 0.3)"
                            stroke-width="2"
                            marker-end="url(#arrowhead)"
                        />
                    {/each}
                    <defs>
                        <marker
                            id="arrowhead"
                            markerWidth="10"
                            markerHeight="10"
                            refX="9"
                            refY="3"
                            orient="auto"
                        >
                            <polygon points="0 0, 10 3, 0 6" fill="rgba(100, 100, 100, 0.3)" />
                        </marker>
                    </defs>
                    </svg>
                    
                    <!-- Nodes Container (on top of lines) -->
                    <div class="absolute inset-0 z-10" style="width: {svgWidth}px; height: {svgHeight}px;">
                    {#each filteredLayout as node}
                        {@const milestone = milestoneForUi(node.milestone)}
                        {@const status = getMilestoneUnlockStatus(milestone, company, macro)}
                        {@const progress = getMilestoneProgress(milestone, company, macro)}
                        {@const isCompanyUnlocked = company.techState.unlockedMilestones.includes(node.milestone.id)}
                        {@const isGlobalUnlocked = macro.achievedMilestones.includes(node.milestone.id)}
                        
                        <TechMilestoneNode
                            milestone={milestone}
                            unlockStatus={status}
                            progress={progress}
                            isCompanyUnlocked={isCompanyUnlocked}
                            isGlobalUnlocked={isGlobalUnlocked}
                            isFocused={company.techState.rdFocus === node.milestone.id}
                            x={node.x}
                            y={node.y}
                            macro={macro}
                            gameDate={gameDate}
                            simulationDayIndex={simulationDayIndex}
                            onSetRDFocus={onSetRDFocus}
                            onTooltipOpen={onNodeTooltipOpen}
                            onTooltipClose={onNodeTooltipClose}
                        />
                    {/each}
                    </div>
                </div>
            </div>
        </div>
    </div>
    
    <!-- Zoom indicator -->
    <div class="absolute bottom-4 left-4 z-10 text-xs text-gray-400">
        Zoom: {Math.round(zoom * 100)}% | Scroll to zoom, drag to pan
    </div>
</div>

<style>
    /* Tech tree container uses full available height from parent */
</style>
