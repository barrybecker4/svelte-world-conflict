import type { MapGrid, MapRegion, MapRegionAppearance } from '../types';
import {
    TILE_DOOR,
    TILE_FLOOR,
    TILE_VOID,
    TILE_WALL,
    getTile,
    type TileMapBounds
} from '../explorationMapGrid';
import {
    blitParchmentSprite,
    pickDungeonFloorSprite,
    ParchmentSprite,
    type ParchmentTileset
} from './parchmentTileset';
import {
    FLOOR_FILL,
    FLOOR_STROKE,
    FOG_FILL,
    MAP_BACKDROP_FILL,
    OUTDOOR_FLOOR_FILL,
    OUTDOOR_FLOOR_STROKE,
    WALL_FILL,
    WALL_STROKE
} from './mapRenderConstants';

export function tileDest(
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

export function blitOrFill(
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

export function paintOutdoorCorridorTiles(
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
