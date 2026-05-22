import type { MapGrid, MapRegion, MapRegionAppearance } from '../types';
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
const OUTDOOR_FLOOR_FILL = '#3d5c2e';
const OUTDOOR_FLOOR_STROKE = '#2d4a22';
const OUTDOOR_WALL_FILL = '#2a4030';
const CAVERN_FLOOR_FILL = '#4a3f32';
const CAVERN_FLOOR_STROKE = '#352c24';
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

function tileInRegion(tx: number, ty: number, region: MapRegion): boolean {
    return tx >= region.x && tx < region.x + region.w && ty >= region.y && ty < region.y + region.h;
}

function isInsideCircle(tx: number, ty: number, region: MapRegion): boolean {
    const cx = region.x + region.w / 2;
    const cy = region.y + region.h / 2;
    const rx = region.w / 2 - 0.35;
    const ry = region.h / 2 - 0.35;
    if (rx <= 0 || ry <= 0) return true;
    const dx = (tx + 0.5 - cx) / rx;
    const dy = (ty + 0.5 - cy) / ry;
    return dx * dx + dy * dy <= 1;
}

/** Visual overlays for non-dungeon region appearances (render-time only). */
export function paintRegionAppearanceOverlays(
    ctx: CanvasRenderingContext2D,
    grid: MapGrid,
    visible: Set<number>,
    bounds: TileMapBounds,
    regions: Record<string, MapRegion>,
    regionAppearance: Record<string, MapRegionAppearance>,
    tilePx: number,
    offsetX: number,
    offsetY: number
): void {
    for (const [locId, region] of Object.entries(regions)) {
        const appearance = regionAppearance[locId];
        if (!appearance || appearance === 'dungeon') continue;

        for (let ty = region.y - 1; ty <= region.y + region.h; ty++) {
            for (let tx = region.x - 1; tx <= region.x + region.w; tx++) {
                const idx = ty * grid.width + tx;
                if (!visible.has(idx)) continue;
                const tile = getTile(grid, tx, ty);
                if (tile === TILE_VOID && appearance !== 'circle') continue;

                const px = (tx - bounds.minX) * tilePx + offsetX;
                const py = (ty - bounds.minY) * tilePx + offsetY;
                const onFloor = tileInRegion(tx, ty, region) && tile === TILE_FLOOR;
                const onWall =
                    tile === TILE_WALL &&
                    (tileInRegion(tx + 1, ty, region) ||
                        tileInRegion(tx - 1, ty, region) ||
                        tileInRegion(tx, ty + 1, region) ||
                        tileInRegion(tx, ty - 1, region));

                if (appearance === 'circle') {
                    if (tileInRegion(tx, ty, region) && !isInsideCircle(tx, ty, region)) {
                        ctx.fillStyle = VOID_FILL;
                        ctx.fillRect(px, py, tilePx, tilePx);
                    }
                    continue;
                }

                if (appearance === 'outdoor' && onFloor) {
                    ctx.fillStyle = OUTDOOR_FLOOR_FILL;
                    ctx.fillRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
                    ctx.strokeStyle = OUTDOOR_FLOOR_STROKE;
                    ctx.lineWidth = 1;
                    ctx.strokeRect(px + 0.5, py + 0.5, tilePx - 1, tilePx - 1);
                } else if (appearance === 'outdoor' && onWall) {
                    ctx.fillStyle = OUTDOOR_WALL_FILL;
                    ctx.fillRect(px, py, tilePx, tilePx);
                    ctx.setLineDash([2, 2]);
                    ctx.strokeStyle = OUTDOOR_FLOOR_STROKE;
                    ctx.lineWidth = 1;
                    ctx.strokeRect(px + 0.5, py + 0.5, tilePx - 1, tilePx - 1);
                    ctx.setLineDash([]);
                } else if (appearance === 'cavern' && onFloor) {
                    ctx.fillStyle = CAVERN_FLOOR_FILL;
                    ctx.fillRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
                    ctx.strokeStyle = CAVERN_FLOOR_STROKE;
                    ctx.lineWidth = 1;
                    ctx.strokeRect(px + 0.5, py + 0.5, tilePx - 1, tilePx - 1);
                } else if (appearance === 'cavern' && onWall) {
                    ctx.strokeStyle = '#57534e';
                    ctx.lineWidth = 1;
                    const jitter = ((tx + ty) % 3) * 0.4;
                    ctx.beginPath();
                    ctx.moveTo(px + jitter, py);
                    ctx.lineTo(px + tilePx - jitter, py + tilePx * 0.4);
                    ctx.lineTo(px + tilePx - jitter * 2, py + tilePx);
                    ctx.stroke();
                }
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
