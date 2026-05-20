import type { MapGrid } from '../types';
import {
    TILE_DOOR,
    TILE_FLOOR,
    TILE_VOID,
    TILE_WALL,
    getTile,
    type TileMapBounds
} from './explorationMapGrid';

export const TILE_PX = 10;

const FLOOR_FILL = '#3d3428';
const FLOOR_STROKE = '#2a231c';
const WALL_FILL = '#1c1917';
const WALL_STROKE = '#57534e';
const DOOR_FILL = '#78716c';
const VOID_FILL = '#0c0a09';
const FOG_FILL = '#0c0a09';

export function paintTileMap(
    ctx: CanvasRenderingContext2D,
    grid: MapGrid,
    visible: Set<number>,
    bounds: TileMapBounds,
    tilePx: number,
    offsetX: number,
    offsetY: number
): void {
    const w = bounds.maxX - bounds.minX;
    const h = bounds.maxY - bounds.minY;
    ctx.fillStyle = VOID_FILL;
    ctx.fillRect(0, 0, w * tilePx, h * tilePx);

    for (let ty = bounds.minY; ty < bounds.maxY; ty++) {
        for (let tx = bounds.minX; tx < bounds.maxX; tx++) {
            const tile = getTile(grid, tx, ty);
            const idx = ty * grid.width + tx;
            const px = (tx - bounds.minX) * tilePx + offsetX;
            const py = (ty - bounds.minY) * tilePx + offsetY;

            if (tile === TILE_VOID) continue;

            if (!visible.has(idx)) {
                ctx.fillStyle = FOG_FILL;
                ctx.fillRect(px, py, tilePx, tilePx);
                continue;
            }

            if (tile === TILE_FLOOR) {
                ctx.fillStyle = FLOOR_FILL;
                ctx.fillRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
                ctx.strokeStyle = FLOOR_STROKE;
                ctx.lineWidth = 1;
                ctx.strokeRect(px + 0.5, py + 0.5, tilePx - 1, tilePx - 1);
            } else if (tile === TILE_WALL) {
                ctx.fillStyle = WALL_FILL;
                ctx.fillRect(px, py, tilePx, tilePx);
                ctx.strokeStyle = WALL_STROKE;
                ctx.lineWidth = 1;
                ctx.strokeRect(px + 0.5, py + 0.5, tilePx - 1, tilePx - 1);
            } else if (tile === TILE_DOOR) {
                ctx.fillStyle = DOOR_FILL;
                ctx.fillRect(px + 2, py + 2, tilePx - 4, tilePx - 4);
            }
        }
    }
}

export function paintPlayerMarkers(
    ctx: CanvasRenderingContext2D,
    markers: Array<{ x: number; y: number; color: string; name: string; isSelf: boolean }>,
    bounds: TileMapBounds,
    tilePx: number,
    offsetX: number,
    offsetY: number
): void {
    const radius = Math.max(4, tilePx * 0.35);
    for (const m of markers) {
        const px = (m.x - bounds.minX) * tilePx + offsetX + tilePx / 2;
        const py = (m.y - bounds.minY) * tilePx + offsetY + tilePx / 2;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fillStyle = m.color;
        ctx.fill();
        ctx.strokeStyle = m.isSelf ? '#fef3c7' : '#1c1917';
        ctx.lineWidth = m.isSelf ? 2 : 1;
        ctx.stroke();
    }
}
