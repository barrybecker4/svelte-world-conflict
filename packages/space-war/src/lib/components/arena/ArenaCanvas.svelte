<script lang="ts">
    import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';
    import type { RenderPositionsRef } from '#lib/client/interpolation/snapshotInterpolation.js';
    import { renderArenaFrame } from '#lib/game/rendering/arenaFrame.js';
    import type { PhaserFlashDisplay } from '#lib/game/simulation/phaserBeam.js';
    import { updateCamera, type CameraState } from '#lib/client/camera/viewport.js';
    import { recenterCameraForZoom, worldViewportSize } from '#lib/client/camera/viewportZoom.js';
    import { createShipExplosion, type ExplosionEffect, type ExplosionSpawn } from '#lib/game/rendering/drawExplosion.js';
    import {
        createPhotonImpact,
        createPhaserImpact,
        type ImpactEffect,
        type ImpactSpawn
    } from '#lib/game/rendering/drawImpact.js';

    interface Props {
        gameState: SpaceWarState;
        localSlotIndex: number | null;
        localPredictedAngle?: number | null;
        phaserFlashes?: PhaserFlashDisplay[];
        explosionSpawns?: ExplosionSpawn[];
        impactSpawns?: ImpactSpawn[];
        zoom?: number;
        renderPositionsRef?: RenderPositionsRef;
    }

    let {
        gameState,
        localSlotIndex,
        localPredictedAngle = null,
        phaserFlashes = [],
        explosionSpawns = [],
        impactSpawns = [],
        zoom = 1,
        renderPositionsRef = undefined
    }: Props = $props();

    let canvasEl: HTMLCanvasElement | undefined = $state();
    let activeExplosions = $state<ExplosionEffect[]>([]);
    let activeImpacts = $state<ImpactEffect[]>([]);
    let consumedExplosionCount = 0;
    let consumedImpactCount = 0;

    /** Mutable refs so the rAF loop always reads the latest props (filled by $effect). */
    const live: {
        gameState: SpaceWarState | null;
        localSlotIndex: number | null;
        localPredictedAngle: number | null;
        phaserFlashes: PhaserFlashDisplay[];
        zoom: number;
    } = {
        gameState: null,
        localSlotIndex: null,
        localPredictedAngle: null,
        phaserFlashes: [],
        zoom: 1
    };

    $effect(() => {
        live.gameState = gameState;
        live.localSlotIndex = localSlotIndex;
        live.localPredictedAngle = localPredictedAngle;
        live.phaserFlashes = phaserFlashes;
        live.zoom = zoom;
    });

    let camera: CameraState = { x: 0, y: 0 };
    let lastZoom = 1;
    let viewportWidth = 800;
    let viewportHeight = 600;

    $effect(() => {
        if (zoom === lastZoom) return;
        camera = recenterCameraForZoom(camera, viewportWidth, viewportHeight, lastZoom, zoom);
        lastZoom = zoom;
    });

    $effect(() => {
        if (explosionSpawns.length <= consumedExplosionCount) return;
        const now = performance.now();
        const newEffects = explosionSpawns
            .slice(consumedExplosionCount)
            .map(spawn => createShipExplosion(spawn.x, spawn.y, spawn.color, now));
        consumedExplosionCount = explosionSpawns.length;
        activeExplosions = [...activeExplosions, ...newEffects];
    });

    $effect(() => {
        if (impactSpawns.length <= consumedImpactCount) return;
        const now = performance.now();
        const newEffects = impactSpawns
            .slice(consumedImpactCount)
            .map(spawn =>
                spawn.variant === 'phaser'
                    ? createPhaserImpact(spawn.x, spawn.y, now)
                    : createPhotonImpact(spawn.x, spawn.y, now)
            );
        consumedImpactCount = impactSpawns.length;
        activeImpacts = [...activeImpacts, ...newEffects];
    });

    $effect(() => {
        if (!canvasEl) return;

        const canvas = canvasEl;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const context = ctx;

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
            if (!state) {
                frameId = requestAnimationFrame(draw);
                return;
            }

            const now = performance.now();
            const slot = live.localSlotIndex;
            const currentZoom = live.zoom;
            const worldVW = worldViewportSize(viewportWidth, currentZoom);
            const worldVH = worldViewportSize(viewportHeight, currentZoom);
            const renderPositions = renderPositionsRef?.current ?? null;
            const myShip = slot !== null ? state.ships[slot] : null;
            if (myShip && myShip.alive && myShip.respawnTicksRemaining <= 0) {
                const camX = renderPositions?.entities[slot!]?.x ?? myShip.x;
                const camY = renderPositions?.entities[slot!]?.y ?? myShip.y;
                camera = updateCamera(camera, camX, camY, worldVW, worldVH, state.worldWidth, state.worldHeight);
            }

            const { remainingExplosions, remainingImpacts } = renderArenaFrame(
                context,
                state,
                {
                    cameraX: camera.x,
                    cameraY: camera.y,
                    viewportWidth,
                    viewportHeight,
                    zoom: currentZoom,
                    localSlotIndex: slot,
                    localPredictedAngle: live.localPredictedAngle,
                    phaserFlashes: live.phaserFlashes,
                    now,
                    renderPositions
                },
                activeExplosions,
                activeImpacts
            );

            if (remainingExplosions.length !== activeExplosions.length) {
                activeExplosions = remainingExplosions;
            }
            if (remainingImpacts.length !== activeImpacts.length) {
                activeImpacts = remainingImpacts;
            }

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
        flex: 1;
        min-height: 0;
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
