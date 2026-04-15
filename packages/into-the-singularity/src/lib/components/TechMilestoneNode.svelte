<script lang="ts">
    import type { TechMilestone } from '$lib/game/techTree/techTree';
    import { computeParallelFrontierDamp, TECH_MILESTONES } from '$lib/game/techTree/techTree';
    import type { MacroState } from '$lib/game/types';
    import { computeExpectedDailyGlobalProgressPercent } from '$lib/game/techTree/techProgress';
    import { getMilestoneIcon } from '$lib/game/techTree/techTreeIcons';
    import { buildTooltipContent, positionTooltip } from '$lib/game/techTree/techTreeTooltip';
    import {
        Brain,
        Cpu,
        Sparkles,
        Bot,
        Zap,
        Battery,
        Flame,
        Heart,
        Dna,
        Activity,
        Headphones,
        MemoryStick,
        Upload,
        Atom,
        Rocket,
        Globe,
        Infinity,
        Layers,
        Sun,
        Recycle,
        Box,
        Shield,
        Hammer,
        Magnet,
        Factory,
        Gem,
        Hand,
        Circle,
        CheckCircle2,
    } from 'lucide-svelte';
    import type { ComponentType } from 'svelte';

    interface Props {
        milestone: TechMilestone;
        unlockStatus: 'unlocked' | 'in_progress' | 'available' | 'locked';
        progress: number;
        isCompanyUnlocked: boolean;
        isGlobalUnlocked: boolean;
        isFocused: boolean;
        x: number;
        y: number;
        onTooltipOpen?: () => void;
        onTooltipClose?: () => void;
        onSetRDFocus?: (milestoneId: string) => void;
        macro?: MacroState | null;
        gameDate?: Date;
        simulationDayIndex?: number;
    }
    
    let {
        milestone,
        unlockStatus,
        progress,
        isCompanyUnlocked,
        isGlobalUnlocked,
        isFocused,
        x,
        y,
        onTooltipOpen,
        onTooltipClose,
        onSetRDFocus,
        macro,
        gameDate,
        simulationDayIndex
    }: Props = $props();

    const dailyGlobalHint = $derived.by(() => {
        if (!macro || !gameDate || simulationDayIndex === undefined) return null;
        if (milestone.globalProgress >= 100) return null;
        const damp = computeParallelFrontierDamp(macro, TECH_MILESTONES, simulationDayIndex);
        const d = computeExpectedDailyGlobalProgressPercent(
            milestone,
            macro,
            gameDate,
            simulationDayIndex,
            damp
        );
        return d > 0 ? d : null;
    });
    
    const iconMap: Record<string, ComponentType> = {
        Brain,
        Cpu,
        Sparkles,
        Bot,
        Zap,
        Battery,
        Flame,
        Heart,
        Dna,
        Activity,
        Headphones,
        MemoryStick,
        Upload,
        Atom,
        Rocket,
        Globe,
        Infinity,
        Layers,
        Sun,
        Recycle,
        Box,
        Shield,
        Hammer,
        Magnet,
        Factory,
        Gem,
        Hand,
    };
    
    const iconName = $derived(getMilestoneIcon(milestone.id, milestone.category));
    const IconComponent = $derived(iconMap[iconName] || Circle);
    
    // Keep category tint in border/text, but make the card background opaque enough that
    // dependency lines behind it don't show through.
    const categoryColors: Record<string, string> = {
        ai: 'border-purple-500/60 text-purple-200',
        robotics: 'border-blue-500/60 text-blue-200',
        energy: 'border-yellow-500/60 text-yellow-200',
        materials: 'border-amber-500/60 text-amber-200',
        biotech: 'border-green-500/60 text-green-200',
        neurotech: 'border-pink-500/60 text-pink-200',
        quantum: 'border-cyan-500/60 text-cyan-200',
        space: 'border-indigo-500/60 text-indigo-200',
    };
    
    const categoryColor = $derived(categoryColors[milestone.category] || 'border-gray-500/60 text-gray-200');
    
    const isUnlocked = $derived(unlockStatus === 'unlocked');
    const isInProgress = $derived(unlockStatus === 'in_progress');
    const isAvailable = $derived(unlockStatus === 'available');
    const isLocked = $derived(unlockStatus === 'locked');

    /** Progress track for milestones not yet unlocked (skip locked: no misleading 0%). */
    const showProgressTrack = $derived(!isUnlocked && (isAvailable || isInProgress));
    const progressDisplay = $derived(Math.min(100, Math.max(0, Math.round(progress))));
    
    const nodeClasses = $derived([
        'tech-milestone-node',
        'absolute',
        'p-3',
        'rounded-lg',
        'border-2',
        'bg-gray-900/95',
        'backdrop-blur-sm',
        'transition-all',
        'duration-300',
        'cursor-pointer',
        'hover:scale-105',
        'hover:z-50',
        categoryColor,
        // Keep the card background opaque so dependency lines don't show through.
        // Use filters/accents instead of opacity on the whole card.
        isInProgress && 'ring-1 ring-blue-400/30',
        isAvailable && 'grayscale-[30%]',
        isLocked && 'grayscale',
        isFocused && 'ring-2 ring-green-400',
    ].filter(Boolean).join(' '));
    
    let showTooltip = $state(false);
    let tooltipTimeout: ReturnType<typeof setTimeout> | null = null;
    let nodeEl: HTMLDivElement | null = $state(null);

    $effect(() => {
        if (typeof document === 'undefined') return;
        if (!showTooltip || !nodeEl) {
            const existing = document.getElementById('tech-tree-tooltip-portal');
            if (existing) {
                existing.remove();
            }
            return;
        }
        let portalEl = document.getElementById('tech-tree-tooltip-portal');
        if (!portalEl) {
            portalEl = document.createElement('div');
            portalEl.id = 'tech-tree-tooltip-portal';
            portalEl.className = 'tech-tree-tooltip-portal';
            portalEl.setAttribute('role', 'tooltip');
            document.body.appendChild(portalEl);
        }
        portalEl.innerHTML = '';
        const globalCtx =
            macro && gameDate && simulationDayIndex !== undefined
                ? { macro, gameDate, simulationDayIndex }
                : undefined;
        portalEl.appendChild(buildTooltipContent(milestone, globalCtx));
        positionTooltip(portalEl, nodeEl);
        const handleUpdate = () => {
            if (nodeEl && document.body.contains(portalEl)) positionTooltip(portalEl, nodeEl);
        };
        window.addEventListener('scroll', handleUpdate, true);
        window.addEventListener('resize', handleUpdate);
        let rafId: number;
        const raf = () => {
            if (nodeEl && document.body.contains(portalEl)) positionTooltip(portalEl, nodeEl);
            rafId = requestAnimationFrame(raf);
        };
        rafId = requestAnimationFrame(raf);
        return () => {
            window.removeEventListener('scroll', handleUpdate, true);
            window.removeEventListener('resize', handleUpdate);
            cancelAnimationFrame(rafId);
            if (document.body.contains(portalEl)) portalEl.remove();
        };
    });
    
    function handleMouseEnter() {
        if (tooltipTimeout) {
            clearTimeout(tooltipTimeout);
        }
        tooltipTimeout = setTimeout(() => {
            showTooltip = true;
            onTooltipOpen?.();
        }, 300);
    }
    
    function handleMouseLeave() {
        if (tooltipTimeout) {
            clearTimeout(tooltipTimeout);
        }
        showTooltip = false;
        onTooltipClose?.();
    }

    function handleClick() {
        if ((isAvailable || isInProgress) && onSetRDFocus) {
            onSetRDFocus(milestone.id);
        }
    }

    function handleKeydown(e: KeyboardEvent) {
        if ((e.key === 'Enter' || e.key === ' ') && (isAvailable || isInProgress) && onSetRDFocus) {
            e.preventDefault();
            onSetRDFocus(milestone.id);
        }
    }
</script>

<div
    bind:this={nodeEl}
    class={nodeClasses}
    style="left: {x}px; top: {y}px; width: 180px;"
    onmouseenter={handleMouseEnter}
    onmouseleave={handleMouseLeave}
    onclick={handleClick}
    onkeydown={handleKeydown}
    role="button"
    tabindex="0"
    title={isAvailable || isInProgress ? 'Click to focus R&D here' : ''}
>
    <div class="flex items-center gap-2 mb-2">
        <div class="flex-shrink-0">
            {#if IconComponent}
                {@const Icon = IconComponent}
                <Icon size={24} />
            {/if}
        </div>
        <div class="flex-1 min-w-0">
            <div class="text-sm font-semibold truncate">
                {milestone.name}
            </div>
            <div class="text-xs opacity-75">
                Difficulty {milestone.difficulty}
            </div>
            {#if dailyGlobalHint != null}
                <div class="text-[10px] opacity-70 leading-tight">Global ~{dailyGlobalHint.toFixed(2)}%/day exp.</div>
            {/if}
        </div>
    </div>

    <!-- Fixed-height row: progress track, completion check, or spacer (locked). -->
    <div class="h-[22px] mb-1 flex items-center w-full">
        {#if showProgressTrack}
            <div
                class="w-full bg-gray-700 rounded-full h-1.5 overflow-hidden"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressDisplay}
                aria-label="Milestone progress, {progressDisplay} percent"
            >
                <div
                    class="bg-blue-500 h-1.5 rounded-full transition-all duration-300"
                    style="width: {progressDisplay}%"
                ></div>
            </div>
        {:else if isUnlocked}
            <div class="flex items-center gap-1.5 min-w-0 w-full" aria-label="Milestone unlocked">
                <CheckCircle2 size={18} class="text-green-400 shrink-0" aria-hidden="true" />
                <div class="text-[10px] leading-tight flex flex-wrap gap-x-1.5 gap-y-0 min-w-0">
                    {#if isCompanyUnlocked}
                        <span class="text-green-400/90">Company</span>
                    {/if}
                    {#if isGlobalUnlocked}
                        <span class="text-blue-400/90">Global</span>
                    {/if}
                </div>
            </div>
        {:else}
            <div class="h-1.5 w-full" aria-hidden="true"></div>
        {/if}
    </div>
    {#if isFocused}
        <div class="text-xs text-green-400 mt-1 font-medium">R&amp;D Focus</div>
    {:else if (isAvailable || isInProgress) && onSetRDFocus}
        <div class="text-xs text-blue-400 mt-1">Click to focus R&D</div>
    {/if}
</div>

<style>
    .tech-milestone-node {
        position: absolute;
        transform: translate(-50%, -50%);
        z-index: 10;
    }

    :global(.tech-tree-tooltip-portal) {
        position: fixed;
        transform: translate(-50%, -100%);
        width: max-content;
        max-width: min(100vw - 2 * 8px, 42rem);
        min-width: 14rem;
        padding: 0.75rem;
        background: rgb(31 41 55);
        border: 1px solid rgb(55 65 81);
        border-radius: 0.5rem;
        box-shadow: 0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1);
        z-index: 99999;
        pointer-events: none;
    }

    :global(.tech-tree-tooltip-portal-inner) {
        color: rgb(243 244 246);
    }

    :global(.tech-tree-tooltip-milestone-img) {
        background: rgb(17 24 39);
    }
</style>

