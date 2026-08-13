<script lang="ts">
    import { worldFromMinimapEvent } from '$lib/renderer/overview/minimapCoords';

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

    function handlePointer(event: PointerEvent): void {
        if (!canvas) return;
        const { x, y } = worldFromMinimapEvent(event, canvas, worldWidth, worldHeight);
        onNavigate(x, y);
    }

    function onPointerDown(event: PointerEvent): void {
        if (!canvas) return;
        dragging = true;
        canvas.setPointerCapture(event.pointerId);
        handlePointer(event);
    }

    function onPointerMove(event: PointerEvent): void {
        if (dragging) handlePointer(event);
    }

    function onPointerUp(event: PointerEvent): void {
        dragging = false;
        if (canvas?.hasPointerCapture(event.pointerId)) {
            canvas.releasePointerCapture(event.pointerId);
        }
    }
</script>

<canvas
    bind:this={canvas}
    width={size}
    height={size}
    class="minimap"
    data-testid="minimap"
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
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
        touch-action: none;
    }
</style>
