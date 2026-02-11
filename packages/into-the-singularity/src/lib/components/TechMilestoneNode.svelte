<script lang="ts">
    import type { TechMilestone, TechEffect } from '$lib/game/techTree/techTree';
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

    const TOOLTIP_GAP = 8;
    const VIEWPORT_PADDING = 8;

    function formatEffectText(effect: TechEffect): string {
        if (effect.type === 'tam_multiply') return `${effect.target} TAM ×${effect.factor}`;
        if (effect.type === 'tam_collapse') return `${effect.target} TAM collapse`;
        if (effect.type === 'unlock_capability') return `Unlock: ${effect.capability}`;
        if (effect.type === 'macro_change') return `${effect.macroField}: ${effect.macroValue}`;
        return '';
    }

    function buildTooltipContent(milestone: TechMilestone): HTMLDivElement {
        const root = document.createElement('div');
        root.className = 'tech-tree-tooltip-portal-inner';
        const nameEl = document.createElement('div');
        nameEl.className = 'text-sm font-semibold mb-1';
        nameEl.textContent = milestone.name;
        root.appendChild(nameEl);
        const descEl = document.createElement('div');
        descEl.className = 'text-xs text-gray-400 mb-2';
        descEl.textContent = milestone.description;
        root.appendChild(descEl);
        const meta = document.createElement('div');
        meta.className = 'text-xs';
        const cat = document.createElement('div');
        cat.className = 'mb-1';
        cat.innerHTML = '<span class="font-semibold">Category:</span> ';
        cat.appendChild(document.createTextNode(milestone.category));
        meta.appendChild(cat);
        const year = document.createElement('div');
        year.className = 'mb-1';
        year.innerHTML = '<span class="font-semibold">Expected Year:</span> ';
        year.appendChild(document.createTextNode(`${milestone.baseUnlockYear} ± ${milestone.variance}`));
        meta.appendChild(year);
        if (milestone.effects.length > 0) {
            const effectsWrap = document.createElement('div');
            effectsWrap.className = 'mt-2';
            effectsWrap.innerHTML = '<span class="font-semibold">Effects:</span>';
            const ul = document.createElement('ul');
            ul.className = 'list-disc list-inside mt-1 space-y-0.5';
            for (const effect of milestone.effects) {
                const li = document.createElement('li');
                li.className = 'text-xs';
                li.textContent = formatEffectText(effect);
                ul.appendChild(li);
            }
            effectsWrap.appendChild(ul);
            meta.appendChild(effectsWrap);
        }
        root.appendChild(meta);
        return root;
    }

    function positionTooltip(portalEl: HTMLElement, triggerEl: HTMLElement) {
        const rect = triggerEl.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const top = rect.top - TOOLTIP_GAP;
        portalEl.style.left = `${centerX}px`;
        portalEl.style.top = `${top}px`;
        portalEl.style.transform = 'translate(-50%, -100%)';
        requestAnimationFrame(() => {
            const tr = portalEl.getBoundingClientRect();
            const vw = typeof window !== 'undefined' ? window.innerWidth : 0;
            const vh = typeof window !== 'undefined' ? window.innerHeight : 0;
            let leftPx = centerX;
            let topPx = top;
            if (tr.left < VIEWPORT_PADDING) leftPx += VIEWPORT_PADDING - tr.left;
            if (tr.right > vw - VIEWPORT_PADDING) leftPx -= tr.right - (vw - VIEWPORT_PADDING);
            if (tr.top < VIEWPORT_PADDING) topPx += VIEWPORT_PADDING - tr.top;
            if (tr.bottom > vh - VIEWPORT_PADDING) topPx -= tr.bottom - (vh - VIEWPORT_PADDING);
            portalEl.style.left = `${leftPx}px`;
            portalEl.style.top = `${topPx}px`;
        });
    }
    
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
    }
    
    let { milestone, unlockStatus, progress, isCompanyUnlocked, isGlobalUnlocked, isFocused, x, y, onTooltipOpen, onTooltipClose, onSetRDFocus }: Props = $props();
    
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
        portalEl.appendChild(buildTooltipContent(milestone));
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
        width: 16rem;
        max-width: calc(100vw - 2 * 8px);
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
</style>

