<script lang="ts">
    import { onDestroy } from 'svelte';
    import type { Spell } from '$lib/game/types';
    import { spellExplanation } from '$lib/game/spell/spellDescriptions';

    interface Props {
        spell: Spell;
    }

    let { spell }: Props = $props();
    const text = $derived(spellExplanation(spell));

    let triggerEl: HTMLSpanElement | null = $state(null);
    let visible = $state(false);
    let hideTimer: ReturnType<typeof setTimeout> | null = null;

    const GAP_PX = 8;
    const MARGIN_PX = 8;
    const MAX_WIDTH_PX = 288;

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
        }, 200);
    }

    onDestroy(() => {
        clearHideTimer();
    });

    $effect(() => {
        if (!visible || typeof document === 'undefined') {
            return undefined;
        }

        const el = document.createElement('div');
        el.setAttribute('role', 'tooltip');
        el.className = 'dnd-spell-tooltip-portal';
        el.textContent = text;

        function position(): void {
            if (!triggerEl) return;
            const rect = triggerEl.getBoundingClientRect();
            const maxW = Math.min(MAX_WIDTH_PX, window.innerWidth - 2 * MARGIN_PX);
            el.style.maxWidth = `${maxW}px`;

            const tipW = el.offsetWidth;
            const tipH = el.offsetHeight;

            let left = rect.left;
            if (left + tipW > window.innerWidth - MARGIN_PX) {
                left = window.innerWidth - MARGIN_PX - tipW;
            }
            if (left < MARGIN_PX) {
                left = MARGIN_PX;
            }

            let top = rect.top - GAP_PX - tipH;
            if (top < MARGIN_PX) {
                top = rect.bottom + GAP_PX;
            }

            el.style.left = `${left}px`;
            el.style.top = `${top}px`;
        }

        document.body.appendChild(el);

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
    class="relative inline max-w-full rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60"
    tabindex="0"
    onmouseenter={open}
    onmouseleave={scheduleClose}
    onfocusin={open}
    onfocusout={scheduleClose}
>
    <span class="cursor-help underline decoration-dotted decoration-stone-500">{spell.name}</span>
</span>

<style>
    :global(.dnd-spell-tooltip-portal) {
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
