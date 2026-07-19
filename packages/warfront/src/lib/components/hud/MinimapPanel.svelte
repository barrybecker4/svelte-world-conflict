<script lang="ts">
    import { worldFromMinimapEvent } from '$lib/renderer/minimapCoords';

    interface Props {
        size?: number;
        onNavigate: (worldX: number, worldY: number) => void;
        /** World dimensions, needed to convert minimap clicks to world coords. */
        worldWidth: number;
        worldHeight: number;
        onCanvasReady: (canvas: HTMLCanvasElement) => void;
    }

    let { size = 200, onNavigate, worldWidth, worldHeight, onCanvasReady }: Props = $props();

    let canvas: HTMLCanvasElement | undefined = $state();
    let dragging = false;

    $effect(() => {
        if (canvas) onCanvasReady(canvas);
    });

    function handlePointer(event: MouseEvent): void {
        if (!canvas) return;
        const { x, y } = worldFromMinimapEvent(event, canvas, worldWidth, worldHeight);
        onNavigate(x, y);
    }
</script>

<canvas
    bind:this={canvas}
    width={size}
    height={size}
    class="minimap"
    data-testid="minimap"
    onmousedown={e => {
        dragging = true;
        handlePointer(e);
    }}
    onmousemove={e => {
        if (dragging) handlePointer(e);
    }}
    onmouseup={() => (dragging = false)}
    onmouseleave={() => (dragging = false)}
    oncontextmenu={e => e.preventDefault()}
></canvas>

<style>
    .minimap {
        display: block;
        border: 1px solid #263041;
        border-radius: 8px;
        background: #0a0f18;
        cursor: crosshair;
        pointer-events: auto;
    }
</style>
