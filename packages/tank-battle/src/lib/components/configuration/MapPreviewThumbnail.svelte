<script lang="ts">
    import type { MapDefinition } from '#lib/game/maps/types.js';
    import { drawMapPreview } from '#lib/game/rendering/mapPreview.js';

    interface Props {
        map: MapDefinition;
        size?: number;
    }

    let { map, size = 96 }: Props = $props();

    let canvasEl: HTMLCanvasElement | undefined = $state();

    $effect(() => {
        if (!canvasEl) return;

        const canvas = canvasEl;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = size;
        canvas.height = size;
        drawMapPreview(ctx, map, size);
    });
</script>

<canvas bind:this={canvasEl} class="map-preview-canvas" aria-hidden="true"></canvas>

<style>
    .map-preview-canvas {
        display: block;
        width: 96px;
        height: 96px;
        border-radius: var(--radius-md, 6px);
        border: 1px solid var(--border-light);
        flex-shrink: 0;
    }
</style>
