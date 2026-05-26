import type { MapGrid, MapRegion, MapRegionAppearance, BlueprintEntityKind } from '../types';
import {
    TILE_DOOR,
    TILE_FLOOR,
    TILE_VOID,
    TILE_WALL,
    getTile,
    type TileMapBounds
} from './explorationMapGrid';
import {
    hashLocationSeed,
    isInsideRegionSilhouette,
    isSilhouetteBoundaryWall,
    shouldShowRegionTile,
    silhouetteNoise,
    tileInRegionBounds
} from './mapRegionSilhouette';
import {
    blitParchmentSprite,
    pickDungeonFloorSprite,
    pickOutdoorFloorSprite,
    ParchmentSprite,
    type ParchmentTileset
} from './parchmentTileset';

export const TILE_PX = 10;

const FLOOR_FILL = '#3d3428';
const FLOOR_STROKE = '#2a231c';
const OUTDOOR_FLOOR_FILL = '#4a5c32';
const OUTDOOR_FLOOR_STROKE = '#354726';
const OUTDOOR_FLOOR_SCORCHED = '#5c4a2e';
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
/** Canvas backdrop behind tiles — matches fog/void so unexplored margins blend in. */
const MAP_BACKDROP_FILL = '#0c0a09';
const CREATURE_FILL = '#b91c1c';
const CREATURE_STROKE = '#fecaca';
const TREE_FILL = '#166534';
const TREE_STROKE = '#86efac';
const STAIRS_FILL = '#78716c';
const STAIRS_STROKE = '#d6d3d1';

function tileDest(
    tx: number,
    ty: number,
    bounds: TileMapBounds,
    tilePx: number,
    offsetX: number,
    offsetY: number
): { px: number; py: number } {
    return {
        px: (tx - bounds.minX) * tilePx + offsetX,
        py: (ty - bounds.minY) * tilePx + offsetY
    };
}

function blitOrFill(
    ctx: CanvasRenderingContext2D,
    tileset: ParchmentTileset | null | undefined,
    sprite: (typeof ParchmentSprite)[keyof typeof ParchmentSprite],
    px: number,
    py: number,
    tilePx: number,
    fill: () => void
): void {
    if (tileset) {
        blitParchmentSprite(ctx, tileset, sprite, px, py, tilePx);
        return;
    }
    fill();
}

export function paintTileMap(
    ctx: CanvasRenderingContext2D,
    grid: MapGrid,
    visible: Set<number>,
    bounds: TileMapBounds,
    tilePx: number,
    offsetX: number,
    offsetY: number,
    tileset?: ParchmentTileset | null
): void {
    const w = bounds.maxX - bounds.minX;
    const h = bounds.maxY - bounds.minY;
    const mapW = w * tilePx;
    const mapH = h * tilePx;

    ctx.fillStyle = MAP_BACKDROP_FILL;
    ctx.fillRect(0, 0, mapW, mapH);

    for (let ty = bounds.minY; ty < bounds.maxY; ty++) {
        for (let tx = bounds.minX; tx < bounds.maxX; tx++) {
            const tile = getTile(grid, tx, ty);
            const idx = ty * grid.width + tx;
            const { px, py } = tileDest(tx, ty, bounds, tilePx, offsetX, offsetY);

            if (tile === TILE_VOID) continue;

            if (!visible.has(idx)) {
                blitOrFill(ctx, tileset, ParchmentSprite.Fog, px, py, tilePx, () => {
                    ctx.fillStyle = FOG_FILL;
                    ctx.fillRect(px, py, tilePx, tilePx);
                });
                continue;
            }

            if (tile === TILE_FLOOR) {
                blitOrFill(
                    ctx,
                    tileset,
                    pickDungeonFloorSprite(tx, ty),
                    px,
                    py,
                    tilePx,
                    () => {
                        ctx.fillStyle = FLOOR_FILL;
                        ctx.fillRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
                        ctx.strokeStyle = FLOOR_STROKE;
                        ctx.lineWidth = 1;
                        ctx.strokeRect(px + 0.5, py + 0.5, tilePx - 1, tilePx - 1);
                    }
                );
            } else if (tile === TILE_WALL) {
                blitOrFill(ctx, tileset, ParchmentSprite.WallDungeon, px, py, tilePx, () => {
                    ctx.fillStyle = WALL_FILL;
                    ctx.fillRect(px, py, tilePx, tilePx);
                    ctx.strokeStyle = WALL_STROKE;
                    ctx.lineWidth = 1;
                    ctx.strokeRect(px + 0.5, py + 0.5, tilePx - 1, tilePx - 1);
                });
            } else if (tile === TILE_DOOR) {
                blitOrFill(ctx, tileset, ParchmentSprite.DoorClosed, px, py, tilePx, () => {
                    ctx.fillStyle = '#57534e';
                    ctx.fillRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
                });
            }
        }
    }
}

function outdoorFloorFill(seed: number, tx: number, ty: number): string {
    const n = silhouetteNoise(seed, tx, ty);
    if (n > 0.72) return OUTDOOR_FLOOR_SCORCHED;
    if (n > 0.55) return '#445a30';
    return OUTDOOR_FLOOR_FILL;
}

function paintOutdoorCorridorTiles(
    ctx: CanvasRenderingContext2D,
    grid: MapGrid,
    visible: Set<number>,
    bounds: TileMapBounds,
    regions: Record<string, MapRegion>,
    regionAppearance: Record<string, MapRegionAppearance>,
    tilePx: number,
    offsetX: number,
    offsetY: number,
    tileset?: ParchmentTileset | null
): void {
    const hasOutdoor = Object.values(regionAppearance).some((a) => a === 'outdoor');
    if (!hasOutdoor) return;

    const roomFloorSet = new Set<number>();
    for (const region of Object.values(regions)) {
        for (let ty = region.y; ty < region.y + region.h; ty++) {
            for (let tx = region.x; tx < region.x + region.w; tx++) {
                roomFloorSet.add(ty * grid.width + tx);
            }
        }
    }

    for (let ty = bounds.minY; ty < bounds.maxY; ty++) {
        for (let tx = bounds.minX; tx < bounds.maxX; tx++) {
            const idx = ty * grid.width + tx;
            if (!visible.has(idx)) continue;
            if (getTile(grid, tx, ty) !== TILE_FLOOR) continue;
            if (roomFloorSet.has(idx)) continue;
            const { px, py } = tileDest(tx, ty, bounds, tilePx, offsetX, offsetY);
            blitOrFill(ctx, tileset, ParchmentSprite.FloorOutdoor, px, py, tilePx, () => {
                ctx.fillStyle = OUTDOOR_FLOOR_FILL;
                ctx.fillRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
                ctx.strokeStyle = OUTDOOR_FLOOR_STROKE;
                ctx.lineWidth = 1;
                ctx.strokeRect(px + 0.5, py + 0.5, tilePx - 1, tilePx - 1);
            });
        }
    }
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
    offsetY: number,
    tileset?: ParchmentTileset | null
): void {
    paintOutdoorCorridorTiles(
        ctx,
        grid,
        visible,
        bounds,
        regions,
        regionAppearance,
        tilePx,
        offsetX,
        offsetY,
        tileset
    );

    const voidSprite = tileset ? ParchmentSprite.Void : null;

    for (const [locId, region] of Object.entries(regions)) {
        const appearance = regionAppearance[locId];
        if (!appearance || appearance === 'dungeon') continue;

        const seed = hashLocationSeed(locId);

        for (let ty = region.y - 1; ty <= region.y + region.h; ty++) {
            for (let tx = region.x - 1; tx <= region.x + region.w; tx++) {
                const idx = ty * grid.width + tx;
                if (!visible.has(idx)) continue;
                const tile = getTile(grid, tx, ty);
                if (tile === TILE_VOID) continue;

                const { px, py } = tileDest(tx, ty, bounds, tilePx, offsetX, offsetY);
                const showTile = shouldShowRegionTile(tx, ty, grid, region, appearance, locId);

                if (!showTile) {
                    if (voidSprite !== null && tileset) {
                        blitParchmentSprite(ctx, tileset, voidSprite, px, py, tilePx);
                    } else {
                        ctx.fillStyle = VOID_FILL;
                        ctx.fillRect(px, py, tilePx, tilePx);
                    }
                    continue;
                }

                const insideSilhouette =
                    tileInRegionBounds(tx, ty, region) &&
                    isInsideRegionSilhouette(tx, ty, region, appearance, locId);
                const onFloor = insideSilhouette && tile === TILE_FLOOR;
                const onWall = isSilhouetteBoundaryWall(tx, ty, grid, region, appearance, locId);

                if (appearance === 'outdoor' && onFloor) {
                    const sprite = tileset
                        ? pickOutdoorFloorSprite(seed, tx, ty)
                        : ParchmentSprite.FloorOutdoor;
                    blitOrFill(ctx, tileset, sprite, px, py, tilePx, () => {
                        ctx.fillStyle = outdoorFloorFill(seed, tx, ty);
                        ctx.fillRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
                        ctx.strokeStyle = OUTDOOR_FLOOR_STROKE;
                        ctx.lineWidth = 1;
                        ctx.strokeRect(px + 0.5, py + 0.5, tilePx - 1, tilePx - 1);
                    });
                } else if (appearance === 'outdoor' && onWall) {
                    blitOrFill(ctx, tileset, ParchmentSprite.WallOutdoor, px, py, tilePx, () => {
                        ctx.fillStyle = OUTDOOR_WALL_FILL;
                        ctx.fillRect(px, py, tilePx, tilePx);
                        ctx.setLineDash([2, 2]);
                        ctx.strokeStyle = OUTDOOR_FLOOR_STROKE;
                        ctx.lineWidth = 1;
                        ctx.strokeRect(px + 0.5, py + 0.5, tilePx - 1, tilePx - 1);
                        ctx.setLineDash([]);
                    });
                } else if (appearance === 'cavern' && onFloor) {
                    blitOrFill(ctx, tileset, ParchmentSprite.FloorCavern, px, py, tilePx, () => {
                        ctx.fillStyle = CAVERN_FLOOR_FILL;
                        ctx.fillRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
                        ctx.strokeStyle = CAVERN_FLOOR_STROKE;
                        ctx.lineWidth = 1;
                        ctx.strokeRect(px + 0.5, py + 0.5, tilePx - 1, tilePx - 1);
                    });
                } else if (appearance === 'cavern' && onWall) {
                    blitOrFill(ctx, tileset, ParchmentSprite.WallCavern, px, py, tilePx, () => {
                        ctx.strokeStyle = '#57534e';
                        ctx.lineWidth = 1;
                        const jitter = ((tx + ty + seed) % 3) * 0.4;
                        ctx.beginPath();
                        ctx.moveTo(px + jitter, py);
                        ctx.lineTo(px + tilePx - jitter, py + tilePx * 0.4);
                        ctx.lineTo(px + tilePx - jitter * 2, py + tilePx);
                        ctx.stroke();
                    });
                } else if (appearance === 'circle' && onFloor) {
                    blitOrFill(ctx, tileset, ParchmentSprite.FloorCircle, px, py, tilePx, () => {
                        ctx.fillStyle = FLOOR_FILL;
                        ctx.fillRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
                        ctx.strokeStyle = FLOOR_STROKE;
                        ctx.lineWidth = 1;
                        ctx.strokeRect(px + 0.5, py + 0.5, tilePx - 1, tilePx - 1);
                    });
                } else if (appearance === 'circle' && onWall) {
                    blitOrFill(ctx, tileset, ParchmentSprite.WallDungeon, px, py, tilePx, () => {
                        ctx.fillStyle = WALL_FILL;
                        ctx.fillRect(px, py, tilePx, tilePx);
                        ctx.strokeStyle = WALL_STROKE;
                        ctx.lineWidth = 1;
                        ctx.strokeRect(px + 0.5, py + 0.5, tilePx - 1, tilePx - 1);
                    });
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

const ENTITY_COLORS: Partial<Record<BlueprintEntityKind, { fill: string; stroke: string }>> = {
    treasure: { fill: '#ca8a04', stroke: '#fef08a' },
    trap: { fill: '#7c2d12', stroke: '#fdba74' },
    puzzle: { fill: '#4338ca', stroke: '#c7d2fe' },
    secretDoor: { fill: '#57534e', stroke: '#d6d3d1' },
    structure: { fill: '#78716c', stroke: '#e7e5e4' }
};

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
    cssH: number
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
