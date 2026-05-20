<script lang="ts">
    import type { Snippet } from 'svelte';
    import {
        clampAsideWidth,
        loadStoredAsideWidth,
        saveAsideWidth
    } from './playSplitPane';

    interface Props {
        left: Snippet;
        right: Snippet;
    }

    let { left, right }: Props = $props();

    let containerEl = $state<HTMLDivElement | undefined>();
    let asideWidth = $state(loadStoredAsideWidth());
    let dragging = $state(false);
    let dragStartX = $state(0);
    let dragStartWidth = $state(0);
    let isWide = $state(false);

    const MD_MIN_PX = 768;

    function syncWide(): void {
        if (typeof window === 'undefined') return;
        isWide = window.matchMedia(`(min-width: ${MD_MIN_PX}px)`).matches;
    }

    function reclampAside(): void {
        if (!containerEl) return;
        const w = containerEl.getBoundingClientRect().width;
        asideWidth = clampAsideWidth(w, asideWidth);
    }

    function onDividerPointerDown(e: PointerEvent): void {
        if (!isWide || e.button !== 0) return;
        dragging = true;
        dragStartX = e.clientX;
        dragStartWidth = asideWidth;
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        e.preventDefault();
    }

    function onDividerPointerMove(e: PointerEvent): void {
        if (!dragging || !containerEl) return;
        const rect = containerEl.getBoundingClientRect();
        const delta = dragStartX - e.clientX;
        asideWidth = clampAsideWidth(rect.width, dragStartWidth + delta);
    }

    function onDividerPointerUp(e: PointerEvent): void {
        if (!dragging) return;
        dragging = false;
        saveAsideWidth(asideWidth);
        try {
            (e.currentTarget as Element).releasePointerCapture(e.pointerId);
        } catch {
            /* already released */
        }
    }

    function onDividerKeyDown(e: KeyboardEvent): void {
        if (!isWide || !containerEl) return;
        const step = e.shiftKey ? 48 : 16;
        const rect = containerEl.getBoundingClientRect();
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            asideWidth = clampAsideWidth(rect.width, asideWidth + step);
            saveAsideWidth(asideWidth);
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            asideWidth = clampAsideWidth(rect.width, asideWidth - step);
            saveAsideWidth(asideWidth);
        }
    }

    $effect(() => {
        if (typeof window === 'undefined') return;
        syncWide();
        const mq = window.matchMedia(`(min-width: ${MD_MIN_PX}px)`);
        const onChange = () => syncWide();
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
    });

    $effect(() => {
        if (containerEl) reclampAside();
    });

    $effect(() => {
        if (!containerEl || typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(() => reclampAside());
        ro.observe(containerEl);
        return () => ro.disconnect();
    });
</script>

<div
    bind:this={containerEl}
    class="split-root flex min-h-0 min-w-0 flex-1 {isWide ? 'split-wide flex-row' : 'split-narrow flex-col'}"
>
    <div class="split-left flex min-h-0 min-w-0 flex-col flex-1">
        {@render left()}
    </div>

    {#if isWide}
        <button
            type="button"
            role="separator"
            aria-orientation="vertical"
            aria-valuenow={asideWidth}
            aria-valuemin={240}
            aria-label="Resize panels"
            class="split-divider shrink-0 {dragging ? 'split-divider-active' : ''}"
            onpointerdown={onDividerPointerDown}
            onpointermove={onDividerPointerMove}
            onpointerup={onDividerPointerUp}
            onpointercancel={onDividerPointerUp}
            onkeydown={onDividerKeyDown}
        ></button>
        <aside
            class="split-right flex min-h-0 shrink-0 flex-col overflow-hidden"
            style:width="{asideWidth}px"
        >
            {@render right()}
        </aside>
    {:else}
        <aside class="split-right flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {@render right()}
        </aside>
    {/if}
</div>

<style>
    .split-divider {
        width: 6px;
        margin: 0 -1px;
        padding: 0;
        border: none;
        cursor: col-resize;
        background: transparent;
        position: relative;
        z-index: 1;
    }
    .split-divider::after {
        content: '';
        position: absolute;
        top: 0;
        bottom: 0;
        left: 2px;
        width: 2px;
        border-radius: 1px;
        background: #44403c;
        transition: background 0.15s;
    }
    .split-divider:hover::after,
    .split-divider:focus-visible::after,
    .split-divider-active::after {
        background: #b45309;
    }
    .split-divider:focus-visible {
        outline: none;
    }
    .split-narrow .split-left {
        min-height: 40%;
    }
</style>
