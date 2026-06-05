import type { BlueprintEntityKind } from '../types';
import { type TileMapBounds } from '../explorationMapGrid';
import {
    blitParchmentSprite,
    ParchmentSprite,
    type ParchmentTileset
} from './parchmentTileset';
import {
    CREATURE_FILL,
    CREATURE_STROKE,
    DOOR_CLOSED_FILL,
    DOOR_CLOSED_STROKE,
    DOOR_OPEN_FILL,
    DOOR_OPEN_STROKE,
    ENTITY_COLORS,
    STAIRS_FILL,
    STAIRS_STROKE,
    TREE_FILL,
    TREE_STROKE
} from './mapRenderConstants';
import { tileDest } from './mapTileBaseRender';

export function paintDoorMarkers(
    ctx: CanvasRenderingContext2D,
    doors: Array<{ x: number; y: number; open: boolean }>,
    bounds: TileMapBounds,
    tilePx: number,
    offsetX: number,
    offsetY: number,
    tileset?: ParchmentTileset | null
): void {
    for (const d of doors) {
        const { px, py } = tileDest(d.x, d.y, bounds, tilePx, offsetX, offsetY);
        const inset = Math.max(2, tilePx * 0.15);
        if (tileset) {
            blitParchmentSprite(
                ctx,
                tileset,
                d.open ? ParchmentSprite.DoorOpen : ParchmentSprite.DoorClosed,
                px,
                py,
                tilePx
            );
            continue;
        }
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

export function paintEntityMarkers(
    ctx: CanvasRenderingContext2D,
    markers: Array<{ x: number; y: number; kind: BlueprintEntityKind; label: string }>,
    bounds: TileMapBounds,
    tilePx: number,
    offsetX: number,
    offsetY: number
): void {
    const size = Math.max(4, tilePx * 0.32);
    for (const m of markers) {
        const colors = ENTITY_COLORS[m.kind] ?? { fill: '#57534e', stroke: '#d6d3d1' };
        const px = (m.x - bounds.minX) * tilePx + offsetX + tilePx / 2;
        const py = (m.y - bounds.minY) * tilePx + offsetY + tilePx / 2;
        ctx.beginPath();
        ctx.rect(px - size, py - size, size * 2, size * 2);
        ctx.fillStyle = colors.fill;
        ctx.fill();
        ctx.strokeStyle = colors.stroke;
        ctx.lineWidth = 1.5;
        ctx.stroke();
    }
}
export function paintCompass(
    ctx: CanvasRenderingContext2D,
    cssW: number,
    _cssH: number
): void {
    const x = cssW - 28;
    const y = 22;
    const r = 10;
    ctx.fillStyle = 'rgba(42, 33, 24, 0.9)';
    ctx.beginPath();
    ctx.arc(x, y, r + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#78716c';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#c9a227';
    ctx.font = 'bold 9px Georgia, serif';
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
    offsetY: number,
    tileset?: ParchmentTileset | null
): void {
    for (const m of markers) {
        const px = (m.x - bounds.minX) * tilePx + offsetX;
        const py = (m.y - bounds.minY) * tilePx + offsetY;
        if (m.kind === 'tree' && tileset) {
            blitParchmentSprite(ctx, tileset, ParchmentSprite.PropTree, px, py, tilePx);
            continue;
        }
        if (m.kind === 'stairs' && tileset) {
            blitParchmentSprite(ctx, tileset, ParchmentSprite.PropStairs, px, py, tilePx);
            continue;
        }
        if (m.kind === 'water' && tileset) {
            blitParchmentSprite(ctx, tileset, ParchmentSprite.PropWater, px, py, tilePx);
            continue;
        }

        const cx = px + tilePx / 2;
        const cy = py + tilePx / 2;
        if (m.kind === 'tree') {
            const r = Math.max(5, tilePx * 0.55);
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fillStyle = TREE_FILL;
            ctx.fill();
            ctx.strokeStyle = TREE_STROKE;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx, cy - r - 2);
            ctx.lineTo(cx - r * 0.6, cy - r * 0.2);
            ctx.lineTo(cx + r * 0.6, cy - r * 0.2);
            ctx.closePath();
            ctx.fillStyle = '#15803d';
            ctx.fill();
        } else if (m.kind === 'stairs') {
            const w = Math.max(6, tilePx * 0.7);
            const h = Math.max(5, tilePx * 0.5);
            ctx.fillStyle = STAIRS_FILL;
            ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
            ctx.strokeStyle = STAIRS_STROKE;
            ctx.lineWidth = 1;
            ctx.strokeRect(cx - w / 2 + 0.5, cy - h / 2 + 0.5, w - 1, h - 1);
            ctx.strokeStyle = STAIRS_STROKE;
            for (let i = 1; i <= 3; i++) {
                const ly = cy - h / 2 + (h * i) / 4;
                ctx.beginPath();
                ctx.moveTo(cx - w / 2 + 1, ly);
                ctx.lineTo(cx + w / 2 - 1, ly);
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
