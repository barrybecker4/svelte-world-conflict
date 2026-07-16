<script lang="ts">
    import { shouldOfferExpand } from './sceneImageLogic';

    interface Props {
        url?: string | null;
        alt?: string;
        locationName?: string | null;
    }

    let { url = null, alt = 'Scene illustration', locationName = null }: Props = $props();

    const PREVIEW_LEAVE_DELAY_MS = 175;

    let imgEl = $state<HTMLImageElement | undefined>();
    let canExpand = $state(false);
    let showPreview = $state(false);
    let naturalW = $state(0);
    let naturalH = $state(0);
    let leaveTimeout: ReturnType<typeof setTimeout> | undefined;

    function clearLeaveTimeout(): void {
        if (leaveTimeout !== undefined) {
            clearTimeout(leaveTimeout);
            leaveTimeout = undefined;
        }
    }

    function hidePreview(): void {
        clearLeaveTimeout();
        showPreview = false;
    }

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

    function onHoverEnter(): void {
        if (!canExpand) return;
        clearLeaveTimeout();
        showPreview = true;
    }

    function onHoverLeave(): void {
        clearLeaveTimeout();
        leaveTimeout = setTimeout(() => {
            leaveTimeout = undefined;
            showPreview = false;
        }, PREVIEW_LEAVE_DELAY_MS);
    }

    function onBlur(): void {
        hidePreview();
    }

    function onKeyDown(e: KeyboardEvent): void {
        if (e.key === 'Escape') hidePreview();
    }

    $effect(() => {
        url;
        if (typeof window === 'undefined' || !url || !imgEl) return;
        if (typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(() => updateCanExpand());
        ro.observe(imgEl);
        return () => ro.disconnect();
    });

    $effect(() => {
        return () => clearLeaveTimeout();
    });
</script>

<svelte:window onkeydown={onKeyDown} />

{#if url}
    {#if canExpand}
        <button
            type="button"
            class="scene-image-wrap scene-image-expand shrink-0"
            aria-label="Expand scene illustration"
            onmouseenter={onHoverEnter}
            onmouseleave={onHoverLeave}
            onfocus={onHoverEnter}
            onblur={onBlur}
        >
            <img bind:this={imgEl} src={url} {alt} class="scene-image w-full cursor-zoom-in" onload={onLoad} />
            {#if locationName}
                <div class="location-overlay">
                    <span class="location-label">Current Location</span>
                    <span class="location-name">{locationName}</span>
                </div>
            {/if}
        </button>
    {:else}
        <div class="scene-image-wrap shrink-0">
            <img bind:this={imgEl} src={url} {alt} class="scene-image w-full" onload={onLoad} />
            {#if locationName}
                <div class="location-overlay">
                    <span class="location-label">Current Location</span>
                    <span class="location-name">{locationName}</span>
                </div>
            {/if}
        </div>
    {/if}
    {#if showPreview && canExpand}
        <div class="scene-preview-backdrop" role="dialog" aria-label="Full size scene" tabindex="-1">
            <img
                src={url}
                {alt}
                class="scene-preview-img"
                style:max-width="min(90vw, {naturalW}px)"
                style:max-height="90vh"
                onmouseenter={onHoverEnter}
                onmouseleave={onHoverLeave}
            />
        </div>
    {/if}
{:else}
    <div class="scene-placeholder">
        <div class="art-glow"></div>
        <span class="placeholder-text">Scene art appears when the DM paints a new vista</span>
        {#if locationName}
            <div class="location-overlay">
                <span class="location-label">Current Location</span>
                <span class="location-name">{locationName}</span>
            </div>
        {/if}
    </div>
{/if}

<style>
    .scene-image-wrap,
    .scene-placeholder {
        display: block;
        width: 100%;
        position: relative;
        aspect-ratio: 4/3;
        overflow: hidden;
        flex-shrink: 0;
    }

    .scene-placeholder {
        background: linear-gradient(160deg, #1c0800 0%, #3d1a00 40%, #1a0e00 70%, #0a0f1a 100%);
    }

    .art-glow {
        position: absolute;
        inset: 0;
        background: radial-gradient(ellipse at 35% 35%, rgba(251, 191, 36, 0.07) 0%, transparent 60%);
        pointer-events: none;
    }

    .placeholder-text {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        text-align: center;
        font-size: 0.62rem;
        line-height: 1.8;
        color: rgba(148, 163, 184, 0.2);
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
        pointer-events: none;
    }
    .scene-preview-img {
        object-fit: contain;
        width: auto;
        height: auto;
        border-radius: 0.5rem;
        border: 1px solid #44403c;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
        pointer-events: auto;
    }
</style>
