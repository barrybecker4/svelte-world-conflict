<script lang="ts">
    import type { TechMilestone } from '$lib/game/techTree';
    import { getMilestoneIcon } from '$lib/game/techTreeIcons';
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
        DollarSign,
        TrendingUp,
        Infinity,
        Circle,
    } from 'lucide-svelte';
    import type { ComponentType } from 'svelte';
    
    interface Props {
        milestone: TechMilestone;
        unlockStatus: 'unlocked' | 'in_progress' | 'available' | 'locked';
        progress: number;
        isCompanyUnlocked: boolean;
        isGlobalUnlocked: boolean;
        x: number;
        y: number;
    }
    
    let { milestone, unlockStatus, progress, isCompanyUnlocked, isGlobalUnlocked, x, y }: Props = $props();
    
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
        DollarSign,
        TrendingUp,
        Infinity,
    };
    
    const iconName = getMilestoneIcon(milestone.id, milestone.category);
    const IconComponent = iconMap[iconName] || Circle;
    
    const categoryColors: Record<string, string> = {
        ai: 'bg-purple-500/20 border-purple-500/50 text-purple-300',
        robotics: 'bg-blue-500/20 border-blue-500/50 text-blue-300',
        energy: 'bg-yellow-500/20 border-yellow-500/50 text-yellow-300',
        biotech: 'bg-green-500/20 border-green-500/50 text-green-300',
        neurotech: 'bg-pink-500/20 border-pink-500/50 text-pink-300',
        quantum: 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300',
        space: 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300',
        economic: 'bg-orange-500/20 border-orange-500/50 text-orange-300',
    };
    
    const categoryColor = categoryColors[milestone.category] || 'bg-gray-500/20 border-gray-500/50 text-gray-300';
    
    const isUnlocked = $derived(unlockStatus === 'unlocked');
    const isInProgress = $derived(unlockStatus === 'in_progress');
    const isAvailable = $derived(unlockStatus === 'available');
    const isLocked = $derived(unlockStatus === 'locked');
    
    const nodeClasses = $derived([
        'tech-milestone-node',
        'absolute',
        'p-3',
        'rounded-lg',
        'border-2',
        'transition-all',
        'duration-300',
        'cursor-pointer',
        'hover:scale-105',
        'hover:z-50',
        categoryColor,
        isUnlocked && 'opacity-100 filter-none',
        isInProgress && 'opacity-90 filter-none',
        isAvailable && 'opacity-70 grayscale-[30%]',
        isLocked && 'opacity-40 grayscale-100',
    ].filter(Boolean).join(' '));
    
    let showTooltip = $state(false);
    let tooltipTimeout: ReturnType<typeof setTimeout> | null = null;
    
    function handleMouseEnter() {
        if (tooltipTimeout) {
            clearTimeout(tooltipTimeout);
        }
        tooltipTimeout = setTimeout(() => {
            showTooltip = true;
        }, 300);
    }
    
    function handleMouseLeave() {
        if (tooltipTimeout) {
            clearTimeout(tooltipTimeout);
        }
        showTooltip = false;
    }
</script>

<div
    class={nodeClasses}
    style="left: {x}px; top: {y}px; width: 180px;"
    onmouseenter={handleMouseEnter}
    onmouseleave={handleMouseLeave}
    role="button"
    tabindex="0"
>
    <div class="flex items-center gap-2 mb-2">
        <div class="flex-shrink-0">
            <svelte:component this={IconComponent} size={24} />
        </div>
        <div class="flex-1 min-w-0">
            <div class="text-sm font-semibold truncate" title={milestone.name}>
                {milestone.name}
            </div>
            <div class="text-xs opacity-75">
                {milestone.baseUnlockYear}
            </div>
        </div>
    </div>
    
    {#if isInProgress}
        <div class="w-full bg-gray-700 rounded-full h-1.5 mb-1">
            <div
                class="bg-blue-500 h-1.5 rounded-full transition-all duration-300"
                style="width: {progress}%"
            ></div>
        </div>
    {/if}
    
    {#if isUnlocked}
        <div class="text-xs flex items-center gap-1">
            {#if isCompanyUnlocked}
                <span class="text-green-400">✓ Company</span>
            {/if}
            {#if isGlobalUnlocked}
                <span class="text-blue-400">✓ Global</span>
            {/if}
        </div>
    {/if}
    
    {#if showTooltip}
        <div
            class="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-64 p-3 bg-gray-800 border border-gray-700 rounded-lg shadow-xl z-50 pointer-events-none"
            style="transform: translateX(-50%) translateY(-100%);"
        >
            <div class="text-sm font-semibold mb-1">{milestone.name}</div>
            <div class="text-xs text-gray-400 mb-2">{milestone.description}</div>
            <div class="text-xs">
                <div class="mb-1">
                    <span class="font-semibold">Category:</span> {milestone.category}
                </div>
                <div class="mb-1">
                    <span class="font-semibold">Expected Year:</span> {milestone.baseUnlockYear} ± {milestone.variance}
                </div>
                {#if milestone.effects.length > 0}
                    <div class="mt-2">
                        <span class="font-semibold">Effects:</span>
                        <ul class="list-disc list-inside mt-1 space-y-0.5">
                            {#each milestone.effects as effect}
                                <li class="text-xs">
                                    {#if effect.type === 'tam_multiply'}
                                        {effect.target} TAM ×{effect.factor}
                                    {:else if effect.type === 'tam_collapse'}
                                        {effect.target} TAM collapse
                                    {:else if effect.type === 'unlock_capability'}
                                        Unlock: {effect.capability}
                                    {:else if effect.type === 'macro_change'}
                                        {effect.macroField}: {effect.macroValue}
                                    {/if}
                                </li>
                            {/each}
                        </ul>
                    </div>
                {/if}
            </div>
        </div>
    {/if}
</div>

<style>
    .tech-milestone-node {
        transform: translate(-50%, -50%);
    }
</style>

