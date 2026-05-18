<script lang="ts">
    import { onDestroy } from 'svelte';
    import type { Snippet } from 'svelte';

    interface Props {
        text: string;
        /** 'top' (default) or 'bottom'. Use 'bottom' when trigger is near the top of the viewport (e.g. in a dialog). */
        placement?: 'top' | 'bottom';
        children?: Snippet;
    }

    let { text, placement = 'top', children }: Props = $props();
    let showTooltip = $state(false);
    let tooltipElement: HTMLDivElement | null = $state(null);
    let triggerElement: HTMLButtonElement | HTMLSpanElement | null = $state(null);
    let hideDelayTimer: ReturnType<typeof setTimeout> | null = null;
    /** Skip fade-in when the portal was recreated quickly (e.g. chart layout tick). */
    let skipNextFadeIn = $state(false);

    const HIDE_DELAY_MS = 200;
    const VIEWPORT_MARGIN_PX = 8;
    const GAP_PX = 8;
    const MAX_WIDTH_PX = 450;

    function clearHideTimer(): void {
        if (hideDelayTimer == null) return;
        clearTimeout(hideDelayTimer);
        hideDelayTimer = null;
    }

    function openTooltip(): void {
        clearHideTimer();
        showTooltip = true;
    }

    function scheduleCloseTooltip(): void {
        clearHideTimer();
        hideDelayTimer = setTimeout(() => {
            hideDelayTimer = null;
            showTooltip = false;
        }, HIDE_DELAY_MS);
    }

    function portalClassName(): string {
        const base =
            placement === 'bottom' ? 'metric-tooltip-portal metric-tooltip-portal-bottom' : 'metric-tooltip-portal';
        return skipNextFadeIn ? `${base} metric-tooltip-portal-no-animate` : base;
    }

    function updateTooltipPosition(): void {
        if (!tooltipElement || !triggerElement) return;
        const rect = triggerElement.getBoundingClientRect();
        const maxW = Math.min(MAX_WIDTH_PX, window.innerWidth - 2 * VIEWPORT_MARGIN_PX);
        tooltipElement.style.maxWidth = `${maxW}px`;

        const tipW = tooltipElement.offsetWidth;
        const tipH = tooltipElement.offsetHeight;

        let left = rect.left + rect.width / 2 - tipW / 2;
        left = Math.max(
            VIEWPORT_MARGIN_PX,
            Math.min(left, window.innerWidth - VIEWPORT_MARGIN_PX - tipW)
        );

        let top: number;
        if (placement === 'bottom') {
            top = rect.bottom + GAP_PX;
            if (top + tipH > window.innerHeight - VIEWPORT_MARGIN_PX) {
                top = rect.top - GAP_PX - tipH;
            }
        } else {
            top = rect.top - GAP_PX - tipH;
            if (top < VIEWPORT_MARGIN_PX) {
                top = rect.bottom + GAP_PX;
            }
        }
        top = Math.max(
            VIEWPORT_MARGIN_PX,
            Math.min(top, window.innerHeight - VIEWPORT_MARGIN_PX - tipH)
        );

        tooltipElement.style.left = `${left}px`;
        tooltipElement.style.top = `${top}px`;
        tooltipElement.style.transform = 'none';
    }

    function ensurePortal(): void {
        if (typeof document === 'undefined') return;
        if (!tooltipElement) {
            tooltipElement = document.createElement('div');
            tooltipElement.setAttribute('role', 'tooltip');
            document.body.appendChild(tooltipElement);
        }
        tooltipElement.className = portalClassName();
        tooltipElement.textContent = text;
        updateTooltipPosition();
        requestAnimationFrame(() => updateTooltipPosition());
    }

    function removePortal(): void {
        if (tooltipElement?.parentNode) {
            tooltipElement.parentNode.removeChild(tooltipElement);
        }
        if (tooltipElement) {
            skipNextFadeIn = true;
        }
        tooltipElement = null;
    }

    $effect(() => {
        if (showTooltip) {
            if (triggerElement) {
                ensurePortal();
            }
            const handleUpdate = () => updateTooltipPosition();
            window.addEventListener('scroll', handleUpdate, true);
            window.addEventListener('resize', handleUpdate);
            const raf = requestAnimationFrame(() => updateTooltipPosition());
            return () => {
                cancelAnimationFrame(raf);
                window.removeEventListener('scroll', handleUpdate, true);
                window.removeEventListener('resize', handleUpdate);
            };
        }
        if (!showTooltip) {
            removePortal();
            skipNextFadeIn = false;
        }
        return undefined;
    });

    $effect(() => {
        if (showTooltip && tooltipElement) {
            tooltipElement.textContent = text;
            updateTooltipPosition();
        }
    });

    onDestroy(() => {
        clearHideTimer();
        removePortal();
    });
</script>

<div class="metric-tooltip-container relative inline-block" class:metric-tooltip-container-inline={!!children}>
    {#if children}
        <span
            bind:this={triggerElement}
            class="metric-tooltip-trigger metric-tooltip-trigger-inline"
            role="group"
            aria-label="More information"
            tabindex="0"
            onmouseenter={openTooltip}
            onmouseleave={scheduleCloseTooltip}
            onfocusin={openTooltip}
            onfocusout={scheduleCloseTooltip}
        >
            {@render children()}
        </span>
    {/if}
    {#if !children}
        <button
            bind:this={triggerElement}
            type="button"
            class="metric-tooltip-trigger"
            onmouseenter={openTooltip}
            onmouseleave={scheduleCloseTooltip}
            onfocus={openTooltip}
            onblur={scheduleCloseTooltip}
            aria-label="Show metric information"
        >
            <svg
                class="w-4 h-4 text-gray-500 hover:text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
            >
                <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
            </svg>
        </button>
    {/if}
</div>

<style>
    .metric-tooltip-container {
        display: inline-flex;
        align-items: center;
        margin-left: 4px;
    }

    .metric-tooltip-container-inline {
        margin-left: 0;
    }

    .metric-tooltip-trigger {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: help;
        background: none;
        border: none;
        padding: 0;
        margin: 0;
        outline: none;
    }

    .metric-tooltip-trigger-inline {
        cursor: help;
        border-radius: 2px;
    }

    :global(.metric-tooltip-portal) {
        position: fixed;
        transform: none;
        box-sizing: border-box;
        background: rgba(17, 24, 39, 0.95);
        color: #f3f4f6;
        padding: 0.75rem 1rem;
        border-radius: 6px;
        font-size: 0.875rem;
        line-height: 1.5;
        white-space: pre-line;
        width: max-content;
        min-width: min(300px, calc(100vw - 1rem));
        max-width: min(450px, calc(100vw - 1rem));
        z-index: 99999;
        pointer-events: none;
        border: 1px solid rgba(96, 165, 250, 0.3);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
        opacity: 0;
        animation: metricTooltipFadeIn 0.2s ease-out forwards;
    }

    :global(.metric-tooltip-portal-no-animate) {
        opacity: 1;
        animation: none;
    }

    @keyframes metricTooltipFadeIn {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }
</style>
