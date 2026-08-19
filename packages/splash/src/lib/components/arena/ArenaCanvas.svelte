<script lang="ts">
    import type { SplashState } from '$lib/game/entities/gameTypes';
    import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { unpackSoupBase64, unpackOccupancyBase64 } from '$lib/mpm';
    import { holeCentersForPlayers } from '$lib/game/simulation/arenaLayout';
    import {
        createPaintStrokeTracker,
        pointerToCell,
        type PaintStrokeTracker
    } from '$lib/client/input/paintInput';
    import { createPaintIndicatorEmitter } from '$lib/client/input/paintIndicatorInput';
    import {
        renderFluid,
        type RenderBuffers
    } from '$lib/game/rendering/particleRenderers';
    import {
        soupPaletteFromPlayers,
        spigotColorFromPlayer
    } from '$lib/game/rendering/playerVisuals';
    import {
        drawPaintIndicators,
        visiblePaintIndicators
    } from '$lib/game/rendering/paintIndicators';

    interface Props {
        gameState: SplashState;
        localSlotIndex: number | null;
        paintEnabled?: boolean;
        onPaintCells?: (cells: number[]) => void;
        onPaintStrokeEnd?: () => void;
        /** Publish local paint cursor for other players (null cell = inactive). */
        onPaintIndicator?: (cell: number | null) => void;
    }

    let {
        gameState,
        localSlotIndex,
        paintEnabled = false,
        onPaintCells = undefined,
        onPaintStrokeEnd = undefined,
        onPaintIndicator = undefined
    }: Props = $props();

    let canvasEl: HTMLCanvasElement | undefined = $state();
    let stroking = false;
    let strokeTracker: PaintStrokeTracker = createPaintStrokeTracker();
    let renderBuffers: RenderBuffers | null = null;
    /** Live local stroke cell for immediate pen/eraser draw (before room echo). */
    let liveLocalCell: number | null = null;

    const live: {
        gameState: SplashState | null;
        localSlotIndex: number | null;
        onPaintIndicator?: (cell: number | null) => void;
        liveLocalCell: number | null;
    } = {
        gameState: null,
        localSlotIndex: null,
        onPaintIndicator: undefined,
        liveLocalCell: null
    };

    const indicatorEmitter = createPaintIndicatorEmitter(cell => {
        liveLocalCell = cell;
        live.liveLocalCell = cell;
        live.onPaintIndicator?.(cell);
    });

    $effect(() => {
        live.gameState = gameState;
        live.localSlotIndex = localSlotIndex;
        live.onPaintIndicator = onPaintIndicator;
        live.liveLocalCell = liveLocalCell;
    });

    function emitCells(cells: number[]) {
        if (cells.length === 0 || !onPaintCells) return;
        onPaintCells(cells);
    }

    function handlePointerDown(e: PointerEvent) {
        if (!paintEnabled || !canvasEl || !onPaintCells) return;
        canvasEl.setPointerCapture(e.pointerId);
        stroking = true;
        const hit = pointerToCell(e.clientX, e.clientY, canvasEl);
        if (!hit) return;
        indicatorEmitter.set(hit.cell);
        emitCells(strokeTracker.begin(hit));
    }

    function handlePointerMove(e: PointerEvent) {
        if (!stroking || !paintEnabled || !canvasEl) return;
        const hit = pointerToCell(e.clientX, e.clientY, canvasEl);
        if (!hit) return;
        indicatorEmitter.set(hit.cell);
        emitCells(strokeTracker.move(hit));
    }

    function endStroke(e: PointerEvent) {
        if (!canvasEl) return;
        if (canvasEl.hasPointerCapture(e.pointerId)) {
            canvasEl.releasePointerCapture(e.pointerId);
        }
        if (!stroking) return;
        stroking = false;
        strokeTracker.end();
        indicatorEmitter.set(null);
        onPaintStrokeEnd?.();
    }

    function handlePointerLeave(e: PointerEvent) {
        if (!canvasEl) return;
        // Captured drags keep moving even off-canvas; ending here would punch holes.
        if (canvasEl.hasPointerCapture(e.pointerId)) return;
        endStroke(e);
    }

    function indicatorsForFrame(state: SplashState): ReturnType<typeof visiblePaintIndicators> {
        const fromState = visiblePaintIndicators(state.seats, state.players);
        const localSlot = live.localSlotIndex;
        const localCell = live.liveLocalCell;
        if (localSlot === null || localCell === null) return fromState;

        const player = state.players.find(p => p.slotIndex === localSlot);
        if (!player) return fromState;
        const mode =
            state.seats.find(s => s.slotIndex === localSlot)?.paintMode ?? 'build';
        const withoutLocal = fromState.filter(ind => ind.slotIndex !== localSlot);
        withoutLocal.push({
            slotIndex: localSlot,
            color: player.color,
            cell: localCell,
            mode
        });
        return withoutLocal;
    }

    function drawFrame(ctx: CanvasRenderingContext2D, state: SplashState, w: number, h: number) {
        ctx.fillStyle = '#0a1628';
        ctx.fillRect(0, 0, w, h);

        const n = SPLASH_CONSTANTS.GRID_N;
        const cellW = w / n;
        const cellH = h / n;
        const occ = state.fluid.occupancyB64
            ? unpackOccupancyBase64(state.fluid.occupancyB64, n)
            : null;

        const method = state.settings.renderMethod ?? SPLASH_CONSTANTS.CONFIG.RENDER_METHOD.default;
        if (state.fluid.soupB64 && state.fluid.particleCount > 0) {
            const soup = unpackSoupBase64(state.fluid.soupB64);
            renderBuffers = renderFluid(
                ctx,
                soup,
                soupPaletteFromPlayers(state.players),
                w,
                h,
                method,
                renderBuffers,
                occ
            );
        }

        // Occupancy (white structures) — after fluid so walls sit on top of soup.
        if (occ) {
            ctx.fillStyle = '#f8fafc';
            for (let j = 0; j < n; j++) {
                for (let i = 0; i < n; i++) {
                    if (!occ[i + j * n]) continue;
                    const sx = i * cellW;
                    const sy = (n - 1 - j) * cellH;
                    ctx.fillRect(sx, sy, cellW + 0.5, cellH + 0.5);
                }
            }
        }

        // Spigots (top) and holes (bottom)
        const centers = holeCentersForPlayers(state.players.length, n);
        const sideGutter = SPLASH_CONSTANTS.GUTTER_CELLS;
        const topGutter = SPLASH_CONSTANTS.TOP_GUTTER_CELLS;
        const spigotDepth = SPLASH_CONSTANTS.SPIGOT_DEPTH_CELLS;
        const holeR = SPLASH_CONSTANTS.HOLE_RADIUS_CELLS;
        const spigotHalf = SPLASH_CONSTANTS.SPIGOT_HALF_WIDTH_CELLS;
        const spigotW = spigotHalf * 2 + 1;

        for (let c = 0; c < centers.length; c++) {
            const cx = centers[c]!;
            const color = state.players[c]?.color ?? SPLASH_CONSTANTS.PLAYER_COLORS[c % 4]!;

            // Spigot sits in the top of the reserved gutter; 2 cells below stay empty for overflow.
            const spigotLeft = cx - spigotHalf;
            ctx.fillStyle = spigotColorFromPlayer(color);
            ctx.fillRect(spigotLeft * cellW, 0, spigotW * cellW, spigotDepth * cellH);
            ctx.strokeStyle = 'rgba(255,255,255,0.55)';
            ctx.lineWidth = 1;
            ctx.strokeRect(spigotLeft * cellW, 0, spigotW * cellW, spigotDepth * cellH);

            // Hole mouth at bottom
            ctx.beginPath();
            ctx.fillStyle = '#020617';
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            const hx = (cx + 0.5) * cellW;
            const hy = h - holeR * cellH;
            ctx.arc(hx, hy, holeR * cellW, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }

        // Gutter hint lines
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sideGutter * cellW, 0);
        ctx.lineTo(sideGutter * cellW, h);
        ctx.moveTo((n - sideGutter) * cellW, 0);
        ctx.lineTo((n - sideGutter) * cellW, h);
        ctx.moveTo(0, topGutter * cellH);
        ctx.lineTo(w, topGutter * cellH);
        ctx.stroke();

        drawPaintIndicators(ctx, indicatorsForFrame(state), w, h, n);
    }

    $effect(() => {
        const canvas = canvasEl;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let raf = 0;
        const resize = () => {
            const parent = canvas.parentElement;
            const w = parent?.clientWidth ?? 800;
            const h = parent?.clientHeight ?? 600;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.floor(w * dpr);
            canvas.height = Math.floor(h * dpr);
            canvas.style.width = `${w}px`;
            canvas.style.height = `${h}px`;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };

        resize();
        const ro = new ResizeObserver(resize);
        if (canvas.parentElement) ro.observe(canvas.parentElement);

        const loop = () => {
            const state = live.gameState;
            const parent = canvas.parentElement;
            const w = parent?.clientWidth ?? 800;
            const h = parent?.clientHeight ?? 600;
            if (state) drawFrame(ctx, state, w, h);
            raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);

        return () => {
            cancelAnimationFrame(raf);
            ro.disconnect();
        };
    });
</script>

<canvas
    bind:this={canvasEl}
    class="arena-canvas"
    class:paintable={paintEnabled}
    data-testid="arena-canvas"
    aria-label="Splash fluid arena"
    onpointerdown={handlePointerDown}
    onpointermove={handlePointerMove}
    onpointerup={endStroke}
    onpointercancel={endStroke}
    onpointerleave={handlePointerLeave}
></canvas>

<style>
    .arena-canvas {
        display: block;
        width: 100%;
        height: 100%;
        touch-action: none;
        cursor: default;
        background: #0a1628;
    }
    .arena-canvas.paintable {
        cursor: crosshair;
    }
</style>
