<script lang="ts">
    import type { TankBattleState } from '$lib/game/entities/gameTypes';
    import type { RenderPositionsRef } from '$lib/client/interpolation/snapshotInterpolation';
    import {
        createExplosion,
        type ExplosionEffect,
        type ExplosionSpawn
    } from '$lib/game/rendering/drawExplosion';
    import {
        createImpact,
        type ImpactEffect,
        type ImpactSpawn
    } from '$lib/game/rendering/drawImpact';
    import { renderArenaFrame } from '$lib/game/rendering/arenaFrame';

    interface Props {
        gameState: TankBattleState;
        renderPositionsRef?: RenderPositionsRef;
        explosionSpawns?: ExplosionSpawn[];
        impactSpawns?: ImpactSpawn[];
        countdownText?: string;
    }

    let {
        gameState,
        renderPositionsRef = undefined,
        explosionSpawns = [],
        impactSpawns = [],
        countdownText = ''
    }: Props = $props();

    let canvasEl: HTMLCanvasElement | undefined = $state();
    let activeExplosions = $state<ExplosionEffect[]>([]);
    let activeImpacts = $state<ImpactEffect[]>([]);
    let consumedExplosionCount = 0;
    let consumedImpactCount = 0;

    $effect(() => {
        if (explosionSpawns.length <= consumedExplosionCount) return;
        const now = performance.now();
        const newEffects = explosionSpawns
            .slice(consumedExplosionCount)
            .map(spawn => createExplosion(spawn.x, spawn.y, spawn.color, now));
        consumedExplosionCount = explosionSpawns.length;
        activeExplosions = [...activeExplosions, ...newEffects];
    });

    $effect(() => {
        if (impactSpawns.length <= consumedImpactCount) return;
        const now = performance.now();
        const newEffects = impactSpawns
            .slice(consumedImpactCount)
            .map(spawn => createImpact(spawn.x, spawn.y, spawn.kind, spawn.color, now));
        consumedImpactCount = impactSpawns.length;
        activeImpacts = [...activeImpacts, ...newEffects];
    });

    $effect(() => {
        if (!canvasEl) return;

        const canvas = canvasEl;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const context = ctx;

        let frameId: number | null = null;

        function draw() {
            const now = performance.now();
            const w = gameState.arenaWidth;
            const h = gameState.arenaHeight;
            if (canvas.width !== w) canvas.width = w;
            if (canvas.height !== h) canvas.height = h;

            const { remainingExplosions, remainingImpacts } = renderArenaFrame(
                context,
                gameState,
                activeExplosions,
                activeImpacts,
                countdownText,
                now,
                renderPositionsRef?.current ?? null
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
            if (frameId !== null) cancelAnimationFrame(frameId);
        };
    });
</script>

<div
    class="arena-wrapper"
    style="--arena-w: {gameState.arenaWidth}; --arena-h: {gameState.arenaHeight}"
>
    <canvas bind:this={canvasEl} class="arena-canvas" aria-label="Tank battle arena"></canvas>
</div>

<style>
    .arena-wrapper {
        width: min(
            100%,
            calc(100% * var(--arena-w) / var(--arena-h)),
            calc(100dvh * var(--arena-w) / var(--arena-h))
        );
        aspect-ratio: var(--arena-w) / var(--arena-h);
        max-height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        border: 2px solid rgba(34, 211, 238, 0.3);
        border-radius: 8px;
        box-shadow: 0 0 30px rgba(34, 211, 238, 0.1);
    }

    .arena-canvas {
        display: block;
        width: 100%;
        height: 100%;
    }
</style>
