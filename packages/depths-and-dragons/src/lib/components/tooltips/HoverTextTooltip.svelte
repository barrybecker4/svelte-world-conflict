<script lang="ts">
    import { onDestroy } from 'svelte';
    import {
        placeTooltipAboveOrBelow,
        tooltipMaxWidthPx
    } from './tooltipPosition';

    interface Props {
        /** Trigger label shown inline. */
        label: string;
        /** Tooltip body text. */
        text: string;
    }

    let { label, text }: Props = $props();

    let triggerEl: HTMLSpanElement | null = $state(null);
    let visible = $state(false);
    let hideTimer: ReturnType<typeof setTimeout> | null = null;

    const GAP_PX = 8;
    const MARGIN_PX = 8;
    const MAX_WIDTH_PX = 288;
    const HIDE_DELAY_MS = 200;

    function clearHideTimer(): void {
        if (hideTimer == null) return;
        clearTimeout(hideTimer);
        hideTimer = null;
    }

    function open(): void {
        clearHideTimer();
        visible = true;
    }

    function scheduleClose(): void {
        clearHideTimer();
        hideTimer = setTimeout(() => {
            hideTimer = null;
            visible = false;
        }, HIDE_DELAY_MS);
    }

    onDestroy(() => {
        clearHideTimer();
    });

    $effect(() => {
        if (!visible || typeof document === 'undefined') return undefined;

        const el = document.createElement('div');
        el.setAttribute('role', 'tooltip');
        el.className = 'dnd-hover-tooltip-portal';
        el.textContent = text;
        document.body.appendChild(el);

        function position(): void {
            if (!triggerEl) return;
            const rect = triggerEl.getBoundingClientRect();
            el.style.maxWidth = `${tooltipMaxWidthPx(MAX_WIDTH_PX, window.innerWidth, MARGIN_PX)}px`;
            const pos = placeTooltipAboveOrBelow(
                rect,
                { width: el.offsetWidth, height: el.offsetHeight },
                { width: window.innerWidth, height: window.innerHeight },
                { gapPx: GAP_PX, marginPx: MARGIN_PX }
            );
            el.style.left = `${pos.left}px`;
            el.style.top = `${pos.top}px`;
        }

        const reposition = () => requestAnimationFrame(position);
        reposition();
        requestAnimationFrame(reposition);

        window.addEventListener('scroll', reposition, true);
        window.addEventListener('resize', reposition);

        return () => {
            window.removeEventListener('scroll', reposition, true);
            window.removeEventListener('resize', reposition);
            el.remove();
        };
    });
</script>

<span
    bind:this={triggerEl}
    role="button"
    tabindex="0"
    aria-describedby={visible ? 'dnd-hover-tooltip' : undefined}
    class="relative inline max-w-full rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60"
    onmouseenter={open}
    onmouseleave={scheduleClose}
    onfocusin={open}
    onfocusout={scheduleClose}
>
    <span class="cursor-help underline decoration-dotted decoration-stone-500">{label}</span>
</span>

<style>
    :global(.dnd-hover-tooltip-portal) {
        pointer-events: none;
        position: fixed;
        z-index: 10000;
        box-sizing: border-box;
        width: max-content;
        max-width: min(18rem, calc(100vw - 1rem));
        word-break: break-word;
        border-radius: 0.375rem;
        border: 1px solid rgba(56, 189, 248, 0.3);
        background: rgba(3, 7, 18, 0.95);
        padding: 0.5rem 0.625rem;
        text-align: left;
        font-size: 0.75rem;
        line-height: 1.375;
        color: #f5f5f4;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
    }
</style>
