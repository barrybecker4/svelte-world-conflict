<script lang="ts">
    import { onDestroy } from 'svelte';
    import type { Snippet } from 'svelte';

    interface Props {
        /** When null, children render with no hover preview. */
        imageUrl: string | null;
        children: Snippet;
    }

    let { imageUrl, children }: Props = $props();

    let triggerEl: HTMLDivElement | null = $state(null);
    let portalEl: HTMLDivElement | null = null;
    let show = $state(false);

    const PREVIEW_MAX_W = 640;
    const GAP = 8;

    function updatePosition() {
        if (!triggerEl || !portalEl) return;
        const rect = triggerEl.getBoundingClientRect();
        const margin = 8;
        const vw = window.innerWidth;
        const vh = window.innerHeight;

        let portalW = portalEl.offsetWidth;
        if (portalW <= 0) {
            portalW = Math.min(PREVIEW_MAX_W, vw - margin * 2);
        }
        let portalH = portalEl.offsetHeight;
        if (portalH <= 0) {
            portalH = Math.min(vh * 0.5, 360);
        }

        const spaceAbove = rect.top - margin;
        const spaceBelow = vh - rect.bottom - margin;
        const placeAbove = spaceAbove >= spaceBelow;

        let top: number;
        if (placeAbove) {
            top = rect.top - GAP - portalH;
        } else {
            top = rect.bottom + GAP;
        }

        let left = rect.left + rect.width / 2 - portalW / 2;
        if (left < margin) {
            left = margin;
        }
        if (left + portalW > vw - margin) {
            left = vw - margin - portalW;
        }

        if (top < margin) {
            top = margin;
        }
        if (top + portalH > vh - margin) {
            top = vh - margin - portalH;
        }

        portalEl.style.left = `${left}px`;
        portalEl.style.top = `${top}px`;
    }

    $effect(() => {
        void imageUrl;
        if (!show || typeof document === 'undefined' || !triggerEl) {
            if (portalEl?.parentNode) {
                portalEl.parentNode.removeChild(portalEl);
            }
            portalEl = null;
            return undefined;
        }
        const src = imageUrl;
        if (!src) {
            if (portalEl?.parentNode) {
                portalEl.parentNode.removeChild(portalEl);
            }
            portalEl = null;
            return undefined;
        }

        const div = document.createElement('div');
        div.className = 'event-log-hover-portal';
        div.setAttribute('role', 'tooltip');

        const img = document.createElement('img');
        img.src = src;
        img.alt = '';
        img.decoding = 'async';
        img.className = 'event-log-hover-img';
        img.addEventListener('load', () => updatePosition());
        img.addEventListener('error', () => {
            show = false;
        });

        div.appendChild(img);
        document.body.appendChild(div);
        portalEl = div;
        updatePosition();

        const handle = () => updatePosition();
        window.addEventListener('scroll', handle, true);
        window.addEventListener('resize', handle);

        return () => {
            window.removeEventListener('scroll', handle, true);
            window.removeEventListener('resize', handle);
            if (div.parentNode) {
                div.parentNode.removeChild(div);
            }
            if (portalEl === div) {
                portalEl = null;
            }
        };
    });

    onDestroy(() => {
        if (portalEl?.parentNode) {
            portalEl.parentNode.removeChild(portalEl);
        }
        portalEl = null;
    });
</script>

{#if imageUrl}
    <div
        bind:this={triggerEl}
        class="event-log-hover-trigger block w-full min-w-0"
        role="group"
        aria-label="Event row"
        onmouseenter={() => (show = true)}
        onmouseleave={() => (show = false)}
    >
        {@render children()}
    </div>
{:else}
    <div class="block w-full min-w-0">
        {@render children()}
    </div>
{/if}

<style>
    :global(.event-log-hover-portal) {
        position: fixed;
        z-index: 99999;
        max-width: 640px;
        pointer-events: none;
        border-radius: 8px;
        overflow: hidden;
        border: 1px solid rgba(96, 165, 250, 0.35);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55);
        background: rgb(17, 24, 39);
        opacity: 0;
        animation: eventLogHoverFade 0.15s ease-out forwards;
    }

    :global(.event-log-hover-img) {
        display: block;
        max-width: 640px;
        width: auto;
        height: auto;
        max-height: min(85vh, 720px);
        object-fit: contain;
    }

    @keyframes eventLogHoverFade {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }

    .event-log-hover-trigger {
        outline: none;
    }

    @media (prefers-reduced-motion: reduce) {
        :global(.event-log-hover-portal) {
            animation: none;
            opacity: 1;
        }
    }
</style>
