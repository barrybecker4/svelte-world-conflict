<script lang="ts">
    import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
    import type { RenderPositionsRef } from '#lib/client/interpolation/snapshotInterpolation.js';
    import { createExplosion, type ExplosionEffect, type ExplosionSpawn } from '#lib/game/rendering/drawExplosion.js';
    import { createImpact, type ImpactEffect, type ImpactSpawn } from '#lib/game/rendering/drawImpact.js';
    import { renderArenaFrame } from '#lib/game/rendering/arenaFrame.js';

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
    let consumedExplosionCount = 0;
    let consumedImpactCount = 0;

    /**
     * Mutable live refs so the rAF loop always reads the latest props without
     * re-subscribing (and tearing down) when gameState updates every tick.
     */
    const live: {
        gameState: TankBattleState | null;
        countdownText: string;
        explosions: ExplosionEffect[];
        impacts: ImpactEffect[];
    } = {
        gameState: null,
        countdownText: '',
        explosions: [],
        impacts: []
    };

    $effect(() => {
        live.gameState = gameState;
        live.countdownText = countdownText;
    });

    $effect(() => {
        if (explosionSpawns.length <= consumedExplosionCount) return;
        const now = performance.now();
        const newEffects = explosionSpawns
            .slice(consumedExplosionCount)
            .map(spawn => createExplosion(spawn.x, spawn.y, spawn.color, now));
        consumedExplosionCount = explosionSpawns.length;
        live.explosions = [...live.explosions, ...newEffects];
    });

    $effect(() => {
        if (impactSpawns.length <= consumedImpactCount) return;
        const now = performance.now();
        const newEffects = impactSpawns
            .slice(consumedImpactCount)
            .map(spawn => createImpact(spawn.x, spawn.y, spawn.kind, spawn.color, now));
        consumedImpactCount = impactSpawns.length;
        live.impacts = [...live.impacts, ...newEffects];
    });

    $effect(() => {
        if (!canvasEl) return;

        const canvas = canvasEl;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const context = ctx;

        let frameId: number | null = null;

        function draw() {
            const state = live.gameState;
            if (!state) {
                frameId = requestAnimationFrame(draw);
                return;
            }

            const now = performance.now();
            const w = state.arenaWidth;
            const h = state.arenaHeight;
            if (canvas.width !== w) canvas.width = w;
            if (canvas.height !== h) canvas.height = h;

            const { remainingExplosions, remainingImpacts } = renderArenaFrame(
                context,
                state,
                live.explosions,
                live.impacts,
                live.countdownText,
                now,
                renderPositionsRef?.current ?? null
            );

            live.explosions = remainingExplosions;
            live.impacts = remainingImpacts;

            frameId = requestAnimationFrame(draw);
        }

        frameId = requestAnimationFrame(draw);

        return () => {
            if (frameId !== null) cancelAnimationFrame(frameId);
        };
    });
</script>

<div class="arena-wrapper" style="--arena-w: {gameState.arenaWidth}; --arena-h: {gameState.arenaHeight}">
    <canvas
        bind:this={canvasEl}
        class="arena-canvas"
        data-testid="arena-canvas"
        aria-label="Tank battle arena"
    ></canvas>
</div>

<style>
    /*
     * Contain-fit in the size-container parent. Requires .arena-canvas-wrap to
     * have container-type: size and a definite flex height so cqh != 0.
     */
    .arena-wrapper {
        aspect-ratio: var(--arena-w) / var(--arena-h);
        box-sizing: border-box;
        width: min(100cqw, calc(100cqh * var(--arena-w) / var(--arena-h)));
        height: min(100cqh, calc(100cqw * var(--arena-h) / var(--arena-w)));
        max-width: 100%;
        max-height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        border: 2px solid rgba(34, 211, 238, 0.3);
        border-radius: 8px;
        box-shadow: 0 0 30px rgba(34, 211, 238, 0.1);
        touch-action: none;
        -webkit-user-select: none;
        user-select: none;
        overscroll-behavior: none;
    }

    .arena-canvas {
        display: block;
        width: 100%;
        height: 100%;
    }
</style>
