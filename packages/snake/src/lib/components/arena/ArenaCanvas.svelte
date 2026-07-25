<script lang="ts">
    import type { SnakeState } from '$lib/game/entities/gameTypes';
    import { drawArena } from '$lib/game/rendering/drawArena';

    interface Props {
        gameState: SnakeState;
        overlayText?: string;
    }

    let { gameState, overlayText = '' }: Props = $props();

    let canvasEl: HTMLCanvasElement | undefined = $state();

    $effect(() => {
        if (!canvasEl) return;
        const canvas = canvasEl;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let frameId: number | null = null;

        function draw() {
            const context = canvas.getContext('2d');
            if (!context) return;
            const w = gameState.arenaWidth;
            const h = gameState.arenaHeight;
            if (canvas.width !== w) canvas.width = w;
            if (canvas.height !== h) canvas.height = h;
            drawArena(context, gameState, overlayText, performance.now());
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

    .arena-canvas {
        display: block;
        width: 100%;
        height: 100%;
    }
</style>
