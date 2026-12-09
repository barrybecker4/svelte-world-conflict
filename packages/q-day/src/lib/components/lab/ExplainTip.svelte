<script lang="ts">
    import type { Snippet } from 'svelte';

    interface Props {
        text: string;
        testid?: string;
        children?: Snippet;
    }

    let { text, testid = 'explain-tip', children }: Props = $props();

    let open = $state(false);
    let triggerEl: HTMLSpanElement | undefined = $state();
    let portalEl: HTMLSpanElement | null = null;

    const VIEWPORT_MARGIN = 8;
    const GAP = 6;
    const MAX_WIDTH = 256;

    function show() {
        open = true;
    }

    function hide() {
        open = false;
    }

    function onKeydown(event: KeyboardEvent) {
        if (event.key === 'Escape') {
            hide();
            return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            open = !open;
        }
    }

    function updatePosition() {
        if (!portalEl || !triggerEl) return;
        const rect = triggerEl.getBoundingClientRect();
        const maxW = Math.min(MAX_WIDTH, window.innerWidth - 2 * VIEWPORT_MARGIN);
        portalEl.style.maxWidth = `${maxW}px`;

        const tipW = portalEl.offsetWidth;
        const tipH = portalEl.offsetHeight;

        let left = rect.left + rect.width / 2 - tipW / 2;
        left = Math.max(VIEWPORT_MARGIN, Math.min(left, window.innerWidth - VIEWPORT_MARGIN - tipW));

        let top = rect.top - GAP - tipH;
        if (top < VIEWPORT_MARGIN) {
            top = rect.bottom + GAP;
        }
        top = Math.max(VIEWPORT_MARGIN, Math.min(top, window.innerHeight - VIEWPORT_MARGIN - tipH));

        portalEl.style.left = `${left}px`;
        portalEl.style.top = `${top}px`;
    }

    function ensurePortal() {
        if (typeof document === 'undefined') return;
        if (!portalEl) {
            portalEl = document.createElement('span');
            portalEl.setAttribute('role', 'tooltip');
            portalEl.id = `${testid}-bubble`;
            portalEl.className = 'qday-explain-tip-portal';
            document.body.appendChild(portalEl);
        }
        portalEl.textContent = text;
        updatePosition();
        requestAnimationFrame(updatePosition);
    }

    function destroyPortal() {
        if (portalEl?.parentNode) {
            portalEl.parentNode.removeChild(portalEl);
        }
        portalEl = null;
    }

    $effect(() => {
        if (!open) {
            destroyPortal();
            return;
        }
        ensurePortal();
        const onUpdate = () => updatePosition();
        window.addEventListener('resize', onUpdate);
        window.addEventListener('scroll', onUpdate, true);
        return () => {
            window.removeEventListener('resize', onUpdate);
            window.removeEventListener('scroll', onUpdate, true);
            destroyPortal();
        };
    });

    $effect(() => {
        if (open && portalEl) {
            portalEl.textContent = text;
            portalEl.id = `${testid}-bubble`;
            updatePosition();
        }
    });
</script>

<span class="tip-wrap">
    <span
        bind:this={triggerEl}
        class="tip-trigger"
        data-testid={testid}
        role="button"
        tabindex="0"
        aria-describedby={open ? `${testid}-bubble` : undefined}
        aria-expanded={open}
        onmouseenter={show}
        onmouseleave={hide}
        onfocus={show}
        onblur={hide}
        onkeydown={onKeydown}
    >
        {#if children}
            {@render children()}
        {:else}
            <span class="tip-mark" aria-hidden="true">?</span>
        {/if}
    </span>
</span>

<style>
    .tip-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
        vertical-align: middle;
    }

    .tip-trigger {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        min-height: 28px;
        min-width: 28px;
        justify-content: center;
        padding: 0.15rem;
        color: inherit;
        cursor: help;
        touch-action: manipulation;
    }

    .tip-trigger:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
        border-radius: 0.25rem;
    }

    .tip-mark {
        display: inline-flex;
        width: 1.25rem;
        height: 1.25rem;
        align-items: center;
        justify-content: center;
        border-radius: 999px;
        font-size: 0.75rem;
        font-weight: 700;
        color: var(--game-accent-100);
        background: var(--game-accent-700);
        border: 1px solid var(--game-accent-400);
    }

    :global(.qday-explain-tip-portal) {
        position: fixed;
        z-index: 2000;
        width: max-content;
        max-width: 16rem;
        padding: 0.5rem 0.65rem;
        border-radius: 0.4rem;
        font-size: 0.8rem;
        line-height: 1.35;
        color: #ecfeff;
        background: #134e4a;
        border: 1px solid var(--game-accent-400, #2dd4bf);
        box-shadow: 0 4px 14px rgb(0 0 0 / 0.35);
        pointer-events: none;
    }
</style>
