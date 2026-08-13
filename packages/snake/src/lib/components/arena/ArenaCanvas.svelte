<script lang="ts">
    import { onDestroy } from 'svelte';
    import type { SnakeState } from '$lib/game/entities/gameTypes';
    import { turnRepeatIntervalMs } from '$lib/client/input/turnRepeat';
    import {
        arenaSize,
        createImpact,
        drawArena,
        updateAndDrawImpact,
        type ImpactEffect,
        type ImpactSpawn
    } from '$lib/game/rendering';

    interface Props {
        gameState: SnakeState;
        overlayText?: string;
        impactSpawns?: ImpactSpawn[];
        /** Called after pending crash spawns are turned into active FX (parent should clear). */
        onImpactsConsumed?: () => void;
        /** Local player's slot — highlights their snake; null when spectating. */
        localSlotIndex?: number | null;
        /** When set, non-mouse pointer presses on left/right halves submit turns (hold-to-repeat). */
        onTurn?: (direction: -1 | 1) => void;
        turnEnabled?: boolean;
        /** First touch/pen press on the arena — unlock Web Audio on iOS. */
        onFirstTouch?: () => void;
    }

    let {
        gameState,
        overlayText = '',
        impactSpawns = [],
        onImpactsConsumed,
        localSlotIndex = null,
        onTurn,
        turnEnabled = false,
        onFirstTouch
    }: Props = $props();

    let canvasEl: HTMLCanvasElement | undefined = $state();
    let wrapperEl: HTMLDivElement | undefined = $state();
    let activeImpacts = $state<ImpactEffect[]>([]);
    let consumedImpactCount = 0;
    let repeatInterval: ReturnType<typeof setInterval> | null = null;
    let touched = false;

    function clearRepeat() {
        if (repeatInterval) {
            clearInterval(repeatInterval);
            repeatInterval = null;
        }
    }

    function unlockAudio() {
        if (touched) return;
        touched = true;
        onFirstTouch?.();
    }

    function handlePointerDown(e: PointerEvent) {
        if (!onTurn || !turnEnabled || e.pointerType === 'mouse' || !wrapperEl) return;
        e.preventDefault();
        unlockAudio();
        const rect = wrapperEl.getBoundingClientRect();
        if (rect.width <= 0) return;
        const direction: -1 | 1 = e.clientX < rect.left + rect.width / 2 ? -1 : 1;
        clearRepeat();
        onTurn(direction);
        const intervalMs = turnRepeatIntervalMs(gameState.gameplaySettings.turnAngleDegrees);
        repeatInterval = setInterval(() => {
            if (!turnEnabled) {
                clearRepeat();
                return;
            }
            onTurn(direction);
        }, intervalMs);
    }

    function handlePointerUp(e: PointerEvent) {
        if (e.pointerType === 'mouse') return;
        e.preventDefault();
        clearRepeat();
    }

    $effect(() => {
        if (!turnEnabled) {
            clearRepeat();
        }
    });

    onDestroy(clearRepeat);

    $effect(() => {
        if (impactSpawns.length === 0) {
            consumedImpactCount = 0;
            return;
        }
        if (impactSpawns.length <= consumedImpactCount) return;
        const now = performance.now();
        const newEffects = impactSpawns
            .slice(consumedImpactCount)
            .map(spawn => createImpact(spawn.x, spawn.y, spawn.color, spawn.thickness, now));
        consumedImpactCount = impactSpawns.length;
        activeImpacts = [...activeImpacts, ...newEffects];
        onImpactsConsumed?.();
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
            const { width: w, height: h } = arenaSize(gameState);
            if (canvas.width !== w) canvas.width = w;
            if (canvas.height !== h) canvas.height = h;
            drawArena(context, gameState, overlayText, now, localSlotIndex);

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
    bind:this={wrapperEl}
    class="arena-wrapper"
    class:wrap-board={gameState.gameplaySettings.wrapBoard}
    class:interactive={!!onTurn}
    style="--arena-w: {arenaSize(gameState).width}; --arena-h: {arenaSize(gameState).height}"
    data-testid="arena-canvas"
>
    <canvas
        bind:this={canvasEl}
        class="arena-canvas"
        aria-label="Snake arena — tap left or right half to turn"
        onpointerdown={handlePointerDown}
        onpointerup={handlePointerUp}
        onpointercancel={handlePointerUp}
        onpointerleave={handlePointerUp}
    ></canvas>
</div>

<style>
    /*
     * Contain-fit in the size-container parent. Requires .arena-canvas-wrap to
     * have a definite flex height (stretch, not align-items:center) so cqh != 0.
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
        border: 2px solid rgba(74, 222, 128, 0.35);
        border-radius: 8px;
        box-shadow: 0 0 30px rgba(74, 222, 128, 0.12);
        touch-action: none;
        -webkit-user-select: none;
        user-select: none;
    }

    .arena-wrapper.interactive {
        cursor: crosshair;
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
