import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { isPointVisible, type VisionGrid } from '#lib/game/simulation/map/vision.js';
import { areAllied } from '#lib/game/teams/teams.js';
import type { CameraState } from '#lib/client/camera/camera.js';
import { terrainObstacleWalkable } from '#lib/renderer/helpers/renderHelpers.js';
import { paintCanvasTerrain, require2dContext } from '#lib/renderer/terrain/canvasTerrainPaint.js';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;
const ALERT_COLOR = '#ef4444';

/** A red minimap ring at a world location until `until` (performance.now ms). */
export interface AlertPing {
    x: number;
    y: number;
    until: number;
}

/** Canvas-2D minimap: terrain background cached once, entities + viewport redrawn on demand. */
export class Minimap {
    private terrainCache: HTMLCanvasElement | null = null;

    constructor(private canvas: HTMLCanvasElement) {}

    private buildTerrainCache(state: WarfrontState): HTMLCanvasElement {
        const cache = document.createElement('canvas');
        cache.width = this.canvas.width;
        cache.height = this.canvas.height;
        const ctx = require2dContext(cache, 'Minimap');
        paintCanvasTerrain(ctx, state.arena, cache.width, cache.height, {
            walkableOverride: terrainObstacleWalkable(state)
        });
        return cache;
    }

    draw(
        state: WarfrontState,
        camera: CameraState,
        viewW: number,
        viewH: number,
        localSlot: number | null,
        vision: VisionGrid | null,
        hqPulseUntil = 0,
        alertPing: AlertPing | null = null
    ): void {
        if (!this.terrainCache) this.terrainCache = this.buildTerrainCache(state);
        const ctx = require2dContext(this.canvas, 'Minimap');
        const w = this.canvas.width;
        const h = this.canvas.height;
        const sx = w / state.arena.width;
        const sy = h / state.arena.height;

        ctx.drawImage(this.terrainCache, 0, 0);

        const fogOn = state.gameplaySettings.fogOfWar && vision !== null && localSlot !== null;

        if (fogOn) {
            this.drawFog(ctx, vision!, sx, sy, state);
        }

        this.drawEntities(ctx, state, sx, sy, fogOn, localSlot, vision, hqPulseUntil);
        if (alertPing && performance.now() < alertPing.until) {
            drawAlertRing(ctx, alertPing.x * sx, alertPing.y * sy);
        }

        const halfW = viewW / 2 / camera.zoom;
        const halfH = viewH / 2 / camera.zoom;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1;
        ctx.strokeRect((camera.x - halfW) * sx, (camera.y - halfH) * sy, halfW * 2 * sx, halfH * 2 * sy);
    }

    private drawFog(
        ctx: CanvasRenderingContext2D,
        vision: VisionGrid,
        sx: number,
        sy: number,
        state: WarfrontState
    ): void {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
        const cellW = (CELL * sx * state.arena.cols) / vision.cols;
        const cellH = (CELL * sy * state.arena.rows) / vision.rows;
        for (let row = 0; row < vision.rows; row++) {
            let runStart = -1;
            for (let col = 0; col <= vision.cols; col++) {
                const dark = col < vision.cols && vision.visible[row * vision.cols + col] === 0;
                if (dark && runStart < 0) runStart = col;
                if (!dark && runStart >= 0) {
                    ctx.fillRect(runStart * cellW, row * cellH, (col - runStart) * cellW, cellH + 0.5);
                    runStart = -1;
                }
            }
        }
    }

    private drawEntities(
        ctx: CanvasRenderingContext2D,
        state: WarfrontState,
        sx: number,
        sy: number,
        fogOn: boolean,
        localSlot: number | null,
        vision: VisionGrid | null,
        hqPulseUntil: number
    ): void {
        for (const id of Object.keys(state.structures)) {
            const s = state.structures[id]!;
            if (
                fogOn &&
                localSlot !== null &&
                !areAllied(state, s.owner, localSlot) &&
                !isPointVisible(vision!, s.x, s.y)
            ) {
                continue;
            }
            const player = state.players.find(p => p.slotIndex === s.owner);
            ctx.fillStyle = player?.color ?? '#94a3b8';
            const size = s.type === 'hq' ? 6 : 3.5;
            ctx.fillRect(s.x * sx - size / 2, s.y * sy - size / 2, size, size);
            if (s.type === 'hq') {
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1;
                ctx.strokeRect(s.x * sx - 3, s.y * sy - 3, 6, 6);
                if (localSlot !== null && s.owner === localSlot && performance.now() < hqPulseUntil) {
                    drawAlertRing(ctx, s.x * sx, s.y * sy);
                }
            }
        }
        for (const id of Object.keys(state.units)) {
            const u = state.units[id]!;
            if (
                fogOn &&
                localSlot !== null &&
                !areAllied(state, u.owner, localSlot) &&
                !isPointVisible(vision!, u.x, u.y)
            ) {
                continue;
            }
            const player = state.players.find(p => p.slotIndex === u.owner);
            ctx.fillStyle = player?.color ?? '#94a3b8';
            ctx.fillRect(u.x * sx - 1, u.y * sy - 1, 2.2, 2.2);
        }
    }

    /** Convert a minimap click to world coordinates. */
    toWorld(state: WarfrontState, offsetX: number, offsetY: number, rect: DOMRect): { x: number; y: number } {
        return {
            x: (offsetX / rect.width) * state.arena.width,
            y: (offsetY / rect.height) * state.arena.height
        };
    }

    /** Drop cached terrain so a replacement Minimap can own the canvas. */
    destroy(): void {
        this.terrainCache = null;
    }
}

function drawAlertRing(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.strokeStyle = ALERT_COLOR;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.stroke();
}
