<script lang="ts">
    import { ZOOM_MAX, ZOOM_MIN } from '#lib/client/camera/viewportZoom.js';

    interface Props {
        zoom: number;
        onZoomIn: () => void;
        onZoomOut: () => void;
    }

    let { zoom, onZoomIn, onZoomOut }: Props = $props();

    const atMin = $derived(zoom <= ZOOM_MIN);
    const atMax = $derived(zoom >= ZOOM_MAX);
</script>

<div class="zoom-controls" data-testid="zoom-controls">
    <button
        type="button"
        class="zoom-btn"
        title="Zoom in"
        aria-label="Zoom in"
        disabled={atMax}
        onclick={onZoomIn}
        data-testid="zoom-in">+</button
    >
    <button
        type="button"
        class="zoom-btn"
        title="Zoom out"
        aria-label="Zoom out"
        disabled={atMin}
        onclick={onZoomOut}
        data-testid="zoom-out">−</button
    >
</div>

<style>
    .zoom-controls {
        display: flex;
        flex-direction: row;
        gap: 0.35rem;
    }
    .zoom-btn {
        min-width: 2.75rem;
        min-height: 2.75rem;
        border-radius: 8px;
        border: 1px solid rgba(34, 211, 238, 0.3);
        background: rgba(30, 41, 59, 0.9);
        color: var(--text-primary);
        font-size: 1.25rem;
        line-height: 1;
        -webkit-user-select: none;
        user-select: none;
        -webkit-touch-callout: none;
        touch-action: manipulation;
    }
    .zoom-btn:disabled {
        opacity: 0.4;
    }
</style>
