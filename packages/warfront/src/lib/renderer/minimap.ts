import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { ARENAS } from '$lib/game/maps/arenaDefs';
import { normalizeArenaWater } from '$lib/game/maps/normalizeArena';
import { isPointVisible, type VisionGrid } from '$lib/game/simulation/map/vision';
import { areAllied } from '$lib/game/teams/teams';
import type { CameraState } from '$lib/client/camera/camera';
import { terrainObstacleWalkable } from '$lib/renderer/renderHelpers';
import { THEMES } from '$lib/renderer/themes';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;

function cssColor(hex: number): string {
    return `#${hex.toString(16).padStart(6, '0')}`;
}

/** Canvas-2D minimap: terrain background cached once, entities + viewport redrawn on demand. */
export class Minimap {
    private terrainCache: HTMLCanvasElement | null = null;

    constructor(private canvas: HTMLCanvasElement) {}

    private buildTerrainCache(state: WarfrontState): HTMLCanvasElement {
        const theme = THEMES[ARENAS[state.arena.arenaId].theme];
        const cache = document.createElement('canvas');
        cache.width = this.canvas.width;
        cache.height = this.canvas.height;
        const ctx = cache.getContext('2d')!;
        const sx = cache.width / state.arena.width;
        const sy = cache.height / state.arena.height;

        ctx.fillStyle = cssColor(theme.groundB);
        ctx.fillRect(0, 0, cache.width, cache.height);
        ctx.fillStyle = cssColor(theme.groundA);
        ctx.globalAlpha = 0.45;
        ctx.fillRect(0, 0, cache.width, cache.height);
        ctx.globalAlpha = 1;

        ctx.fillStyle = cssColor(theme.waterB);
        const arena = state.arena;
        const water = normalizeArenaWater(arena);
        for (let row = 0; row < arena.rows; row++) {
            for (let col = 0; col < arena.cols; col++) {
                if (water[row * arena.cols + col] === 1) {
                    ctx.fillRect(col * CELL * sx, row * CELL * sy, Math.ceil(CELL * sx), Math.ceil(CELL * sy));
                }
            }
        }

        // Bridge decks as short brown strokes.
        ctx.strokeStyle = cssColor(theme.bridgeA);
        ctx.lineWidth = Math.max(1.5, 3 * Math.min(sx, sy) * CELL * 0.15);
        ctx.lineCap = 'butt';
        for (const span of arena.bridgeSpans ?? []) {
            const hx = Math.cos(span.angle) * (span.length / 2);
            const hy = Math.sin(span.angle) * (span.length / 2);
            ctx.beginPath();
            ctx.moveTo((span.x - hx) * sx, (span.y - hy) * sy);
            ctx.lineTo((span.x + hx) * sx, (span.y + hy) * sy);
            ctx.stroke();
        }

        ctx.fillStyle = cssColor(theme.blockedB);
        const walkable = terrainObstacleWalkable(state);
        for (let row = 0; row < arena.rows; row++) {
            for (let col = 0; col < arena.cols; col++) {
                if (walkable[row * arena.cols + col] === 0) {
                    ctx.fillRect(col * CELL * sx, row * CELL * sy, Math.ceil(CELL * sx), Math.ceil(CELL * sy));
                }
            }
        }

        ctx.fillStyle = cssColor(theme.mineColor);
        for (const mine of arena.mines) {
            ctx.beginPath();
            ctx.arc(mine.x * sx, mine.y * sy, 2, 0, Math.PI * 2);
            ctx.fill();
        }
        return cache;
    }

    draw(
        state: WarfrontState,
        camera: CameraState,
        viewW: number,
        viewH: number,
        localSlot: number | null,
        vision: VisionGrid | null
    ): void {
        if (!this.terrainCache) this.terrainCache = this.buildTerrainCache(state);
        const ctx = this.canvas.getContext('2d')!;
        const w = this.canvas.width;
        const h = this.canvas.height;
        const sx = w / state.arena.width;
        const sy = h / state.arena.height;

        ctx.drawImage(this.terrainCache, 0, 0);

        const fogOn = state.gameplaySettings.fogOfWar && vision !== null && localSlot !== null;

        // Fog shading.
        if (fogOn) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
            const cellW = (CELL * sx * state.arena.cols) / vision!.cols;
            const cellH = (CELL * sy * state.arena.rows) / vision!.rows;
            for (let row = 0; row < vision!.rows; row++) {
                let runStart = -1;
                for (let col = 0; col <= vision!.cols; col++) {
                    const dark = col < vision!.cols && vision!.visible[row * vision!.cols + col] === 0;
                    if (dark && runStart < 0) runStart = col;
                    if (!dark && runStart >= 0) {
                        ctx.fillRect(runStart * cellW, row * cellH, (col - runStart) * cellW, cellH + 0.5);
                        runStart = -1;
                    }
                }
            }
        }

        // Structures (squares) then units (dots).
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

        // Viewport rectangle.
        const halfW = viewW / 2 / camera.zoom;
        const halfH = viewH / 2 / camera.zoom;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1;
        ctx.strokeRect((camera.x - halfW) * sx, (camera.y - halfH) * sy, halfW * 2 * sx, halfH * 2 * sy);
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
