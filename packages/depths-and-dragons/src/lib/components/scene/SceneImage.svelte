<script lang="ts">
    import { shouldOfferExpand } from './sceneImageLogic';

    interface Props {
        url?: string | null;
        alt?: string;
        locationName?: string | null;
    }

    let { url = null, alt = 'Scene illustration', locationName = null }: Props = $props();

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
                class="scene-image w-full cursor-zoom-in"
                onload={onLoad}
            />
            {#if locationName}
                <div class="location-overlay">
                    <span class="location-label">Location</span>
                    <span class="location-name">{locationName}</span>
                </div>
            {/if}
        </button>
    {:else}
        <div class="scene-image-wrap shrink-0">
            <img
                bind:this={imgEl}
                src={url}
                {alt}
                class="scene-image w-full"
                onload={onLoad}
            />
            {#if locationName}
                <div class="location-overlay">
                    <span class="location-label">Location</span>
                    <span class="location-name">{locationName}</span>
                </div>
            {/if}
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
        position: relative;
        aspect-ratio: 4/3;
        overflow: hidden;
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
        transition: opacity 0.5s ease;
    }
    .location-overlay {
        position: absolute;
        bottom: 0;
        left: 0;
        right: 0;
        background: linear-gradient(to top, rgba(5, 9, 15, 1) 0%, transparent 100%);
        padding: 0.6rem 0.75rem 0.45rem;
        display: flex;
        flex-direction: column;
        gap: 0.1rem;
    }
    .location-label {
        font-size: 0.52rem;
        color: rgba(251, 191, 36, 0.4);
        text-transform: uppercase;
        letter-spacing: 0.1em;
        font-weight: 700;
    }
    .location-name {
        font-size: 0.72rem;
        font-weight: 700;
        color: #e2e8f0;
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
