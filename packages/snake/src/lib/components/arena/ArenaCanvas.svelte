<script lang="ts">
    import type { SnakeState } from '$lib/game/entities/gameTypes';
    import { drawArena } from '$lib/game/rendering/drawArena';
    import {
        createImpact,
        updateAndDrawImpact,
        type ImpactEffect,
        type ImpactSpawn
    } from '$lib/game/rendering/drawImpact';

    interface Props {
        gameState: SnakeState;
        overlayText?: string;
        impactSpawns?: ImpactSpawn[];
    }

    let { gameState, overlayText = '', impactSpawns = [] }: Props = $props();

    let canvasEl: HTMLCanvasElement | undefined = $state();
    let activeImpacts = $state<ImpactEffect[]>([]);
    let consumedImpactCount = 0;

    $effect(() => {
        if (impactSpawns.length <= consumedImpactCount) return;
        const now = performance.now();
        const newEffects = impactSpawns
            .slice(consumedImpactCount)
            .map(spawn => createImpact(spawn.x, spawn.y, spawn.color, spawn.thickness, now));
        consumedImpactCount = impactSpawns.length;
        activeImpacts = [...activeImpacts, ...newEffects];
    });

    $effect(() => {
        if (!canvasEl) return;
        const canvas = canvasEl;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let frameId: number | null = null;

        function draw() {
            const context = canvas.getContext('2d');
            if (!context) return;
            const now = performance.now();
            const w = gameState.arenaWidth;
            const h = gameState.arenaHeight;
            if (canvas.width !== w) canvas.width = w;
            if (canvas.height !== h) canvas.height = h;
            drawArena(context, gameState, overlayText, now);

            const remaining: ImpactEffect[] = [];
            for (const impact of activeImpacts) {
                if (updateAndDrawImpact(context, impact, now)) {
                    remaining.push(impact);
                }
            }
            if (remaining.length !== activeImpacts.length) {
                activeImpacts = remaining;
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
    class:wrap-board={gameState.gameplaySettings.wrapBoard}
    style="--arena-w: {gameState.arenaWidth}; --arena-h: {gameState.arenaHeight}"
    data-testid="arena-canvas"
>
    <canvas bind:this={canvasEl} class="arena-canvas" aria-label="Snake arena"></canvas>
</div>

<style>
    .arena-wrapper {
        width: min(100%, calc(100% * var(--arena-w) / var(--arena-h)), calc(100dvh * var(--arena-w) / var(--arena-h)));
        aspect-ratio: var(--arena-w) / var(--arena-h);
        max-height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        border: 2px solid rgba(74, 222, 128, 0.35);
        border-radius: 8px;
        box-shadow: 0 0 30px rgba(74, 222, 128, 0.12);
    }

    .arena-wrapper.wrap-board {
        border-color: transparent;
        box-shadow: none;
        border-radius: 0;
    }

    .arena-canvas {
        display: block;
        width: 100%;
        height: 100%;
    }
</style>
