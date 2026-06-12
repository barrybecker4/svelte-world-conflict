<script lang="ts">
    import type { MapDefinition } from '$lib/game/maps/types';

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

        const rows = map.grid.length;
        const cols = map.grid[0]?.length ?? 0;
        if (rows === 0 || cols === 0) return;

        canvas.width = size;
        canvas.height = size;

        const cellW = size / cols;
        const cellH = size / rows;

        ctx.fillStyle = '#0a0f1a';
        ctx.fillRect(0, 0, size, size);

        ctx.fillStyle = 'rgba(100, 116, 139, 0.9)';
        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                if (map.grid[row]![col] === 1) {
                    ctx.fillRect(col * cellW, row * cellH, cellW, cellH);
                }
            }
        }

        ctx.strokeStyle = 'rgba(34, 211, 238, 0.8)';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, size - 2, size - 2);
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
