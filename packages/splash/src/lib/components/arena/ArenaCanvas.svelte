<script lang="ts">
    import type { SplashState } from '$lib/game/entities/gameTypes';
    import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { unpackSoupBase64, unpackOccupancyBase64 } from '$lib/mpm';
    import { holeCentersForPlayers } from '$lib/game/simulation/simHost';
    import {
        createPaintStrokeTracker,
        pointerToCell,
        type PaintStrokeTracker
    } from '$lib/client/input/paintInput';

    interface Props {
        gameState: SplashState;
        localSlotIndex: number | null;
        paintEnabled?: boolean;
        onPaintCells?: (cells: number[]) => void;
    }

    let {
        gameState,
        localSlotIndex,
        paintEnabled = false,
        onPaintCells = undefined
    }: Props = $props();

    let canvasEl: HTMLCanvasElement | undefined = $state();
    let stroking = false;
    let strokeTracker: PaintStrokeTracker = createPaintStrokeTracker();

    const live: { gameState: SplashState | null; localSlotIndex: number | null } = {
        gameState: null,
        localSlotIndex: null
    };

    $effect(() => {
        live.gameState = gameState;
        live.localSlotIndex = localSlotIndex;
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
        emitCells(strokeTracker.begin(hit));
    }

    function handlePointerMove(e: PointerEvent) {
        if (!stroking || !paintEnabled || !canvasEl) return;
        const hit = pointerToCell(e.clientX, e.clientY, canvasEl);
        if (!hit) return;
        emitCells(strokeTracker.move(hit));
    }

    function handlePointerUp(e: PointerEvent) {
        if (!canvasEl) return;
        if (canvasEl.hasPointerCapture(e.pointerId)) {
            canvasEl.releasePointerCapture(e.pointerId);
        }
        stroking = false;
        strokeTracker.end();
    }

    function drawFrame(ctx: CanvasRenderingContext2D, state: SplashState, w: number, h: number) {
        const n = SPLASH_CONSTANTS.GRID_N;
        const cellW = w / n;
        const cellH = h / n;

        ctx.fillStyle = '#0a1628';
        ctx.fillRect(0, 0, w, h);

        // Occupancy (white structures)
        if (state.fluid.occupancyB64) {
            const occ = unpackOccupancyBase64(state.fluid.occupancyB64, n);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
            for (let j = 0; j < n; j++) {
                for (let i = 0; i < n; i++) {
                    if (!occ[i + j * n]) continue;
                    const sx = i * cellW;
                    const sy = (n - 1 - j) * cellH;
                    ctx.fillRect(sx, sy, cellW + 0.5, cellH + 0.5);
                }
            }
        }

        // Particles
        if (state.fluid.soupB64 && state.fluid.particleCount > 0) {
            const soup = unpackSoupBase64(state.fluid.soupB64);
            const colors = SPLASH_CONSTANTS.PLAYER_COLORS;
            const r = Math.max(1.2, Math.min(cellW, cellH) * 0.35);
            for (let p = 0; p < soup.count; p++) {
                const c = soup.color[p]! % colors.length;
                ctx.fillStyle = colors[c]!;
                const sx = soup.x[p]! * w;
                const sy = (1 - soup.y[p]!) * h;
                ctx.beginPath();
                ctx.arc(sx, sy, r, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Spigots (top) and holes (bottom)
        const centers = holeCentersForPlayers(state.players.length, n);
        const gutter = SPLASH_CONSTANTS.GUTTER_CELLS;
        const holeR = SPLASH_CONSTANTS.HOLE_RADIUS_CELLS;
        const spigotHalf = SPLASH_CONSTANTS.SPIGOT_HALF_WIDTH_CELLS;
        const spigotW = spigotHalf * 2 + 1;

        for (let c = 0; c < centers.length; c++) {
            const cx = centers[c]!;
            const color = state.players[c]?.color ?? SPLASH_CONSTANTS.PLAYER_COLORS[c % 4]!;

            // Wide spigot nozzle at top
            const spigotJ = n - 1 - gutter;
            const spigotLeft = cx - spigotHalf;
            ctx.fillStyle = color;
            ctx.fillRect(
                spigotLeft * cellW,
                (n - 1 - spigotJ) * cellH,
                spigotW * cellW,
                cellH * 1.8
            );
            ctx.strokeStyle = 'rgba(255,255,255,0.55)';
            ctx.lineWidth = 1;
            ctx.strokeRect(
                spigotLeft * cellW,
                (n - 1 - spigotJ) * cellH,
                spigotW * cellW,
                cellH * 1.8
            );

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
        ctx.moveTo(gutter * cellW, 0);
        ctx.lineTo(gutter * cellW, h);
        ctx.moveTo((n - gutter) * cellW, 0);
        ctx.lineTo((n - gutter) * cellW, h);
        ctx.moveTo(0, gutter * cellH);
        ctx.lineTo(w, gutter * cellH);
        ctx.stroke();

        void live.localSlotIndex;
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
    onpointerup={handlePointerUp}
    onpointercancel={handlePointerUp}
    onpointerleave={handlePointerUp}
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
