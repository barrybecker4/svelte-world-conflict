<script lang="ts">
    import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';
    import { canvasToWorld, drawArenaFrame, type RenderOverrides } from '#lib/game/rendering/arenaFrame.js';
    import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { clampToVoronoiZone } from '#lib/game/table/malletZone.js';
    import { viewFitSize } from '#lib/game/table/viewTransform.js';

    interface Props {
        gameState: WebHockeyState;
        viewSlot: number;
        interactive?: boolean;
        countdownText?: string;
        overrides?: RenderOverrides;
        onMalletSample?: (sample: { x: number; y: number; vx: number; vy: number }) => void;
        onLocalMallet?: (pos: { x: number; y: number } | null) => void;
        /**
         * Unlock Web Audio from pointerdown/up. Pass the PointerEvent through so mouse
         * unlocks on down and touch/pen unlock on up (iOS activation rules).
         */
        onPointerUnlock?: (e: PointerEvent) => void;
    }

    let {
        gameState,
        viewSlot,
        interactive = false,
        countdownText = '',
        overrides = {},
        onMalletSample,
        onLocalMallet,
        onPointerUnlock
    }: Props = $props();

    let canvasEl: HTMLCanvasElement | undefined = $state();
    let wrapperEl: HTMLDivElement | undefined = $state();
    let dragging = false;
    let lastPos: { x: number; y: number; t: number } | null = null;
    let heartbeatInterval: ReturnType<typeof setInterval> | null = null;

    const aspect = $derived.by(() => {
        const fit = viewFitSize(gameState.table, viewSlot);
        return fit.width / fit.height;
    });

    const live: {
        gameState: WebHockeyState | null;
        overrides: RenderOverrides;
        countdownText: string;
        viewSlot: number;
    } = {
        gameState: null,
        overrides: {},
        countdownText: '',
        viewSlot: 0
    };

    $effect(() => {
        live.gameState = gameState;
        live.overrides = overrides;
        live.countdownText = countdownText;
        live.viewSlot = viewSlot;
    });

    $effect(() => {
        if (!canvasEl || !wrapperEl) return;
        const canvas = canvasEl;
        const wrapper = wrapperEl;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const context = ctx;
        let frameId: number | null = null;

        function sizeCanvas() {
            const cssW = Math.max(1, wrapper.clientWidth);
            const cssH = Math.max(1, wrapper.clientHeight);
            const dpr = window.devicePixelRatio || 1;
            const w = Math.max(2, Math.floor(cssW * dpr));
            const h = Math.max(2, Math.floor(cssH * dpr));
            if (canvas.width !== w) canvas.width = w;
            if (canvas.height !== h) canvas.height = h;
        }

        const ro = new ResizeObserver(() => sizeCanvas());
        ro.observe(wrapper);
        sizeCanvas();

        function draw() {
            const state = live.gameState;
            if (!state) {
                frameId = requestAnimationFrame(draw);
                return;
            }
            sizeCanvas();
            drawArenaFrame(context, state, live.viewSlot, live.overrides);

            if (live.countdownText) {
                context.fillStyle = 'rgba(15,23,42,0.45)';
                context.fillRect(0, 0, canvas.width, canvas.height);
                context.fillStyle = '#f8fafc';
                context.font = `bold ${Math.floor(canvas.height * 0.12)}px system-ui,sans-serif`;
                context.textAlign = 'center';
                context.textBaseline = 'middle';
                context.fillText(live.countdownText, canvas.width / 2, canvas.height / 2);
            }

            frameId = requestAnimationFrame(draw);
        }

        frameId = requestAnimationFrame(draw);
        return () => {
            ro.disconnect();
            if (frameId !== null) cancelAnimationFrame(frameId);
        };
    });

    function pointerToClamped(clientX: number, clientY: number) {
        if (!canvasEl) return null;
        const world = canvasToWorld(canvasEl, clientX, clientY, gameState, viewSlot);
        return clampToVoronoiZone(
            world.x,
            world.y,
            viewSlot,
            gameState.table,
            WEB_HOCKEY_CONSTANTS.MALLET_RADIUS
        );
    }

    function onPointerDown(e: PointerEvent) {
        onPointerUnlock?.(e);
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        // Always claim the press: no text selection, and a drag that began just before control was
        // enabled still moves the mallet once it is.
        e.preventDefault();
        dragging = true;
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        if (!interactive) return;
        const pos = pointerToClamped(e.clientX, e.clientY);
        if (!pos) return;
        lastPos = { ...pos, t: performance.now() };
        onLocalMallet?.(pos);
        onMalletSample?.({ x: pos.x, y: pos.y, vx: 0, vy: 0 });

        // Send periodic heartbeat while pointer is held, even if not moving.
        // Prevents idle timeout when holding mallet still (secondary to 60s timeout).
        if (heartbeatInterval) clearInterval(heartbeatInterval);
        heartbeatInterval = setInterval(() => {
            if (dragging && lastPos) {
                onMalletSample?.({ x: lastPos.x, y: lastPos.y, vx: 0, vy: 0 });
            }
        }, 15000); // Every 15 seconds, well under the 60s action timeout
    }

    function onPointerMove(e: PointerEvent) {
        if (!interactive || !dragging) return;
        const pos = pointerToClamped(e.clientX, e.clientY);
        if (!pos) return;
        const now = performance.now();
        let vx = 0;
        let vy = 0;
        if (lastPos) {
            const dt = Math.max(0.008, (now - lastPos.t) / 1000);
            vx = (pos.x - lastPos.x) / dt;
            vy = (pos.y - lastPos.y) / dt;
        }
        lastPos = { ...pos, t: now };
        onLocalMallet?.(pos);
        onMalletSample?.({ x: pos.x, y: pos.y, vx, vy });
    }

    function onPointerUp(e: PointerEvent) {
        if (e.type !== 'lostpointercapture') onPointerUnlock?.(e);
        if (!dragging) return;
        dragging = false;
        lastPos = null;
        onLocalMallet?.(null);
        if (heartbeatInterval) {
            clearInterval(heartbeatInterval);
            heartbeatInterval = null;
        }
        try {
            (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
        } catch {
            // ignore
        }
    }
</script>

<!--
    The hit area fills the whole arena region, not just the letterboxed table, so a press or drag
    that starts beside the table still steers the mallet (positions clamp to the player's zone)
    instead of starting a text selection.
-->
<div
    class="arena-hit"
    data-testid="arena-hit-area"
    role="presentation"
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
    onlostpointercapture={onPointerUp}
    ondragstart={e => e.preventDefault()}
>
    <div class="arena-wrapper" bind:this={wrapperEl} style="--arena-aspect: {aspect}">
        <canvas
            bind:this={canvasEl}
            class="arena-canvas"
            data-testid="arena-canvas"
            aria-label="Web Hockey table"
        ></canvas>
    </div>
</div>

<style>
    /*
     * Contain-fit inside the size container (.arena-area): grow until one pair of
     * opposite edges hits the available box, preserving table aspect ratio.
     */
    .arena-hit {
        place-self: stretch;
        display: grid;
        place-items: center;
        min-width: 0;
        min-height: 0;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        cursor: crosshair;
    }
    .arena-wrapper {
        aspect-ratio: var(--arena-aspect, 0.625);
        width: min(100cqw, calc(100cqh * var(--arena-aspect, 0.625)));
        height: min(100cqh, calc(100cqw / var(--arena-aspect, 0.625)));
        max-width: 100%;
        max-height: 100%;
        display: flex;
        touch-action: none;
        user-select: none;
        border: 2px solid rgba(45, 212, 191, 0.45);
        border-radius: 8px;
        overflow: hidden;
        background: #042f2e;
        box-shadow: 0 0 40px rgba(13, 148, 136, 0.15);
    }
    .arena-canvas {
        width: 100%;
        height: 100%;
        display: block;
        cursor: crosshair;
        touch-action: none;
    }
</style>
