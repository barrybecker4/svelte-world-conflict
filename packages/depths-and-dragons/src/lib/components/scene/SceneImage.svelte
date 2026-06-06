<script lang="ts">
    import { shouldOfferExpand } from './sceneImageLogic';

    interface Props {
        url?: string | null;
        alt?: string;
    }

    let { url = null, alt = 'Scene illustration' }: Props = $props();

    let imgEl = $state<HTMLImageElement | undefined>();
    let canExpand = $state(false);
    let showPreview = $state(false);
    let naturalW = $state(0);
    let naturalH = $state(0);

    function updateCanExpand(): void {
        if (!imgEl) {
            canExpand = false;
            return;
        }
        canExpand = shouldOfferExpand(
            { width: naturalW, height: naturalH },
            { width: imgEl.clientWidth, height: imgEl.clientHeight }
        );
    }

    function onLoad(): void {
        if (!imgEl) return;
        naturalW = imgEl.naturalWidth;
        naturalH = imgEl.naturalHeight;
        updateCanExpand();
    }

    function onMouseEnter(): void {
        if (canExpand) showPreview = true;
    }

    function onMouseLeave(): void {
        showPreview = false;
    }

    function onKeyDown(e: KeyboardEvent): void {
        if (e.key === 'Escape') showPreview = false;
    }

    $effect(() => {
        url;
        if (typeof window === 'undefined' || !url || !imgEl) return;
        if (typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(() => updateCanExpand());
        ro.observe(imgEl);
        return () => ro.disconnect();
    });
</script>

<svelte:window onkeydown={onKeyDown} />

{#if url}
    {#if canExpand}
        <button
            type="button"
            class="scene-image-wrap scene-image-expand shrink-0"
            aria-label="Expand scene illustration"
            onmouseenter={onMouseEnter}
            onmouseleave={onMouseLeave}
            onfocus={onMouseEnter}
            onblur={onMouseLeave}
        >
            <img
                bind:this={imgEl}
                src={url}
                {alt}
                class="scene-image w-full cursor-zoom-in rounded-lg border border-stone-700"
                onload={onLoad}
            />
        </button>
    {:else}
        <div class="scene-image-wrap shrink-0">
            <img
                bind:this={imgEl}
                src={url}
                {alt}
                class="scene-image w-full rounded-lg border border-stone-700"
                onload={onLoad}
            />
        </div>
    {/if}
    {#if showPreview && canExpand}
        <div
            class="scene-preview-backdrop"
            role="dialog"
            aria-label="Full size scene"
            tabindex="-1"
            onmouseenter={onMouseEnter}
            onmouseleave={onMouseLeave}
        >
            <img
                src={url}
                {alt}
                class="scene-preview-img"
                style:max-width="min(90vw, {naturalW}px)"
                style:max-height="90vh"
            />
        </div>
    {/if}
{:else}
    <div
        class="flex h-24 shrink-0 items-center justify-center rounded-lg border border-dashed border-stone-700 text-xs text-stone-500"
    >
        Scene art appears when the DM paints a new vista
    </div>
{/if}

<style>
    .scene-image-wrap {
        display: block;
        width: 100%;
    }
    .scene-image-expand {
        margin: 0;
        padding: 0;
        border: none;
        background: none;
        text-align: inherit;
        font: inherit;
        color: inherit;
        cursor: inherit;
    }
    .scene-image {
        height: auto;
        width: 100%;
        display: block;
    }
    .scene-preview-backdrop {
        position: fixed;
        inset: 0;
        z-index: 50;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        background: rgba(12, 10, 9, 0.85);
        pointer-events: auto;
    }
    .scene-preview-img {
        object-fit: contain;
        width: auto;
        height: auto;
        border-radius: 0.5rem;
        border: 1px solid #44403c;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
    }
</style>
