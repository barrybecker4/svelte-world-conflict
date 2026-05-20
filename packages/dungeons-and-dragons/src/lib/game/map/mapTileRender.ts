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
const DOOR_CLOSED_FILL = '#92400e';
const DOOR_CLOSED_STROKE = '#fcd34d';
const DOOR_OPEN_FILL = '#44403c';
const DOOR_OPEN_STROKE = '#a8a29e';
const VOID_FILL = '#0c0a09';
const FOG_FILL = '#0c0a09';
const CREATURE_FILL = '#b91c1c';
const CREATURE_STROKE = '#fecaca';
const TREE_FILL = '#166534';
const TREE_STROKE = '#86efac';
const STAIRS_FILL = '#78716c';
const STAIRS_STROKE = '#d6d3d1';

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
                ctx.fillStyle = '#57534e';
                ctx.fillRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
            }
        }
    }
}

export function paintDoorMarkers(
    ctx: CanvasRenderingContext2D,
    doors: Array<{ x: number; y: number; open: boolean }>,
    bounds: TileMapBounds,
    tilePx: number,
    offsetX: number,
    offsetY: number
): void {
    for (const d of doors) {
        const px = (d.x - bounds.minX) * tilePx + offsetX;
        const py = (d.y - bounds.minY) * tilePx + offsetY;
        const inset = Math.max(2, tilePx * 0.15);
        ctx.fillStyle = d.open ? DOOR_OPEN_FILL : DOOR_CLOSED_FILL;
        ctx.fillRect(px + inset, py + inset, tilePx - inset * 2, tilePx - inset * 2);
        ctx.strokeStyle = d.open ? DOOR_OPEN_STROKE : DOOR_CLOSED_STROKE;
        ctx.lineWidth = d.open ? 1 : 2;
        ctx.strokeRect(px + inset + 0.5, py + inset + 0.5, tilePx - inset * 2 - 1, tilePx - inset * 2 - 1);
        if (d.open) {
            ctx.strokeStyle = DOOR_OPEN_STROKE;
            ctx.beginPath();
            ctx.moveTo(px + tilePx * 0.25, py + tilePx * 0.5);
            ctx.lineTo(px + tilePx * 0.75, py + tilePx * 0.5);
            ctx.stroke();
        }
    }
}

export function paintCreatureMarkers(
    ctx: CanvasRenderingContext2D,
    markers: Array<{ x: number; y: number; label: string; count: number }>,
    bounds: TileMapBounds,
    tilePx: number,
    offsetX: number,
    offsetY: number
): void {
    const size = Math.max(5, tilePx * 0.42);
    for (const m of markers) {
        const px = (m.x - bounds.minX) * tilePx + offsetX + tilePx / 2;
        const py = (m.y - bounds.minY) * tilePx + offsetY + tilePx / 2;
        ctx.beginPath();
        ctx.moveTo(px, py - size);
        ctx.lineTo(px + size, py);
        ctx.lineTo(px, py + size);
        ctx.lineTo(px - size, py);
        ctx.closePath();
        ctx.fillStyle = CREATURE_FILL;
        ctx.fill();
        ctx.strokeStyle = CREATURE_STROKE;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        if (m.count > 1) {
            ctx.fillStyle = '#fef2f2';
            ctx.font = `bold ${Math.max(8, tilePx * 0.45)}px system-ui,sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(m.count), px, py);
        }
    }
}

/** Screen-space compass: north is up (decreasing grid y). */
export function paintCompass(
    ctx: CanvasRenderingContext2D,
    cssW: number,
    cssH: number
): void {
    const x = cssW - 28;
    const y = 22;
    const r = 10;
    ctx.fillStyle = 'rgba(12, 10, 9, 0.85)';
    ctx.beginPath();
    ctx.arc(x, y, r + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#78716c';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 9px system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', x, y - 3);
    ctx.strokeStyle = '#a8a29e';
    ctx.beginPath();
    ctx.moveTo(x, y + 2);
    ctx.lineTo(x, y + r);
    ctx.stroke();
}

export function paintLandmarkMarkers(
    ctx: CanvasRenderingContext2D,
    markers: Array<{ x: number; y: number; kind: 'tree' | 'stairs' | 'ravine' | 'water' }>,
    bounds: TileMapBounds,
    tilePx: number,
    offsetX: number,
    offsetY: number
): void {
    for (const m of markers) {
        const px = (m.x - bounds.minX) * tilePx + offsetX + tilePx / 2;
        const py = (m.y - bounds.minY) * tilePx + offsetY + tilePx / 2;
        if (m.kind === 'tree') {
            const r = Math.max(5, tilePx * 0.55);
            ctx.beginPath();
            ctx.arc(px, py, r, 0, Math.PI * 2);
            ctx.fillStyle = TREE_FILL;
            ctx.fill();
            ctx.strokeStyle = TREE_STROKE;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(px, py - r - 2);
            ctx.lineTo(px - r * 0.6, py - r * 0.2);
            ctx.lineTo(px + r * 0.6, py - r * 0.2);
            ctx.closePath();
            ctx.fillStyle = '#15803d';
            ctx.fill();
        } else if (m.kind === 'stairs') {
            const w = Math.max(6, tilePx * 0.7);
            const h = Math.max(5, tilePx * 0.5);
            ctx.fillStyle = STAIRS_FILL;
            ctx.fillRect(px - w / 2, py - h / 2, w, h);
            ctx.strokeStyle = STAIRS_STROKE;
            ctx.lineWidth = 1;
            ctx.strokeRect(px - w / 2 + 0.5, py - h / 2 + 0.5, w - 1, h - 1);
            ctx.strokeStyle = STAIRS_STROKE;
            for (let i = 1; i <= 3; i++) {
                const ly = py - h / 2 + (h * i) / 4;
                ctx.beginPath();
                ctx.moveTo(px - w / 2 + 1, ly);
                ctx.lineTo(px + w / 2 - 1, ly);
                ctx.stroke();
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
