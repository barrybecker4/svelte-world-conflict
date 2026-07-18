<script lang="ts">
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

    function toWorld(event: MouseEvent): { x: number; y: number } {
        const rect = canvas!.getBoundingClientRect();
        const scale = Math.min(size / worldWidth, size / worldHeight);
        const offsetX = (size - worldWidth * scale) / 2;
        const offsetY = (size - worldHeight * scale) / 2;
        return {
            x: (event.clientX - rect.left - offsetX) / scale,
            y: (event.clientY - rect.top - offsetY) / scale
        };
    }

    function handlePointer(event: MouseEvent): void {
        const { x, y } = toWorld(event);
        onNavigate(
            Math.max(0, Math.min(worldWidth, x)),
            Math.max(0, Math.min(worldHeight, y))
        );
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
