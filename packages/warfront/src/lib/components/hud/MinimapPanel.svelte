<script lang="ts">
    import { worldFromMinimapEvent } from '#lib/renderer/overview/minimapCoords.js';

    interface Props {
        size?: number;
        onNavigate: (worldX: number, worldY: number) => void;
        /**
         * Issue an order at a world point (right-click = move/rally; left-click while attack-move is armed).
         * Returns true when an order was issued, so the click does not also pan.
         */
        onOrder?: (worldX: number, worldY: number, opts: { attackMove: boolean; queue: boolean }) => boolean;
        /** Attack-move (A) is armed: the next left-click on the minimap attack-moves there. */
        attackMoveArmed?: boolean;
        /** World dimensions, needed to convert minimap clicks to world coords. */
        worldWidth: number;
        worldHeight: number;
        onCanvasReady: (canvas: HTMLCanvasElement) => void;
    }

    let {
        size = 200,
        onNavigate,
        onOrder,
        attackMoveArmed = false,
        worldWidth,
        worldHeight,
        onCanvasReady
    }: Props = $props();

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

    function tryOrder(event: PointerEvent): boolean {
        if (!canvas || !onOrder) return false;
        const isSecondary = event.button === 2;
        const isArmedPrimary = event.button === 0 && attackMoveArmed;
        if (!isSecondary && !isArmedPrimary) return false;
        const { x, y } = worldFromMinimapEvent(event, canvas, worldWidth, worldHeight);
        return onOrder(x, y, { attackMove: isArmedPrimary, queue: event.shiftKey });
    }

    function onPointerDown(event: PointerEvent): void {
        if (!canvas) return;
        if (tryOrder(event)) {
            event.preventDefault();
            return;
        }
        if (event.button === 2) return;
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

<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
<canvas
    bind:this={canvas}
    width={size}
    height={size}
    class="minimap"
    data-testid="minimap"
    role="application"
    aria-label="Minimap"
    aria-describedby="warfront-minimap-keys"
    tabindex="0"
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
    oncontextmenu={e => e.preventDefault()}
></canvas>
<p id="warfront-minimap-keys" class="a11y-hint">Drag to move the camera. Right-click to move selected units there; press A then click to attack-move. F jumps home. Arrow keys pan.</p>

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
    .minimap:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 2px;
    }
    .a11y-hint {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
    }
</style>
