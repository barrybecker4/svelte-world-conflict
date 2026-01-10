<script lang="ts">
    import type { TechMilestone } from '$lib/game/techTree/techTree';
    import { getMilestoneIcon } from '$lib/game/techTree/techTreeIcons';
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
    
    const iconName = $derived(getMilestoneIcon(milestone.id, milestone.category));
    const IconComponent = $derived(iconMap[iconName] || Circle);
    
    // Keep category tint in border/text, but make the card background opaque enough that
    // dependency lines behind it don't show through.
    const categoryColors: Record<string, string> = {
        ai: 'border-purple-500/60 text-purple-200',
        robotics: 'border-blue-500/60 text-blue-200',
        energy: 'border-yellow-500/60 text-yellow-200',
        biotech: 'border-green-500/60 text-green-200',
        neurotech: 'border-pink-500/60 text-pink-200',
        quantum: 'border-cyan-500/60 text-cyan-200',
        space: 'border-indigo-500/60 text-indigo-200',
        economic: 'border-orange-500/60 text-orange-200',
    };
    
    const categoryColor = $derived(categoryColors[milestone.category] || 'border-gray-500/60 text-gray-200');
    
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
            {#if IconComponent}
                {@const Icon = IconComponent}
                <Icon size={24} />
            {/if}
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
            class="absolute left-1/2 -translate-x-1/2 w-64 p-3 bg-gray-800 border border-gray-700 rounded-lg shadow-xl z-50 pointer-events-none"
            style="top: 50%; transform: translateX(-50%) translateY(calc(-100% - 75px));"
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
        position: absolute;
        transform: translate(-50%, -50%);
        z-index: 10;
    }
</style>

