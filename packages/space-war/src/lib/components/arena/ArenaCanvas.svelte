<script lang="ts">
    import type { SpaceWarState } from '$lib/game/entities/gameTypes';
    import { renderArenaFrame } from '$lib/game/rendering/arenaFrame';
    import { updateCamera, type CameraState } from '$lib/client/camera/viewport';

    interface Props {
        gameState: SpaceWarState;
        localSlotIndex: number | null;
        phaserFlash?: { x: number; y: number; angle: number; range: number; alpha: number } | null;
    }

    let { gameState, localSlotIndex, phaserFlash = null }: Props = $props();

    let canvasEl: HTMLCanvasElement | undefined = $state();

    /** Mutable refs so the rAF loop always reads the latest props. */
    const live = {
        gameState,
        localSlotIndex,
        phaserFlash: phaserFlash as Props['phaserFlash']
    };

    $effect(() => {
        live.gameState = gameState;
        live.localSlotIndex = localSlotIndex;
        live.phaserFlash = phaserFlash;
    });

    let camera: CameraState = { x: 0, y: 0 };

    $effect(() => {
        if (!canvasEl) return;

        const canvas = canvasEl;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const context = ctx;

        let viewportWidth = 800;
        let viewportHeight = 600;

        const resize = () => {
            const rect = canvas.parentElement?.getBoundingClientRect();
            if (rect) {
                viewportWidth = Math.floor(rect.width);
                viewportHeight = Math.floor(rect.height);
            }
            canvas.width = viewportWidth;
            canvas.height = viewportHeight;
        };
        resize();

        const ro = new ResizeObserver(resize);
        ro.observe(canvas.parentElement ?? canvas);

        let frameId: number;
        function draw() {
            const state = live.gameState;
            const slot = live.localSlotIndex;
            const myShip = slot !== null ? state.ships[slot] : null;
            if (myShip && myShip.alive && myShip.respawnTicksRemaining <= 0) {
                camera = updateCamera(camera, myShip.x, myShip.y, viewportWidth, viewportHeight);
            }

            renderArenaFrame(context, state, {
                cameraX: camera.x,
                cameraY: camera.y,
                viewportWidth,
                viewportHeight,
                localSlotIndex: slot,
                phaserFlash: live.phaserFlash ?? null
            });
            frameId = requestAnimationFrame(draw);
        }
        frameId = requestAnimationFrame(draw);

        return () => {
            cancelAnimationFrame(frameId);
            ro.disconnect();
        };
    });
</script>

<div class="arena-wrapper">
    <canvas bind:this={canvasEl} class="arena-canvas" aria-label="Space War arena" tabindex="0"></canvas>
</div>

<style>
    .arena-wrapper {
        width: 100%;
        height: 100%;
        min-height: 400px;
        display: flex;
        overflow: hidden;
        border: 2px solid rgba(34, 211, 238, 0.3);
        border-radius: 8px;
        box-shadow: 0 0 30px rgba(34, 211, 238, 0.1);
    }

    .arena-canvas {
        display: block;
        width: 100%;
        height: 100%;
        outline: none;
    }

    .arena-canvas:focus-visible {
        box-shadow: inset 0 0 0 2px var(--game-accent);
    }
</style>
