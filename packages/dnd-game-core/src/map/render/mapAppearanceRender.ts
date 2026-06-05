import type { MapGrid, MapRegion, MapRegionAppearance } from '../types';
import {
    TILE_FLOOR,
    TILE_VOID,
    TILE_WALL,
    getTile,
    type TileMapBounds
} from '../explorationMapGrid';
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
    pickOutdoorFloorSprite,
    ParchmentSprite,
    type ParchmentTileset
} from './parchmentTileset';
import {
    CAVERN_FLOOR_FILL,
    CAVERN_FLOOR_STROKE,
    FLOOR_FILL,
    FLOOR_STROKE,
    OUTDOOR_FLOOR_FILL,
    OUTDOOR_FLOOR_SCORCHED,
    OUTDOOR_FLOOR_STROKE,
    OUTDOOR_WALL_FILL,
    VOID_FILL,
    WALL_FILL,
    WALL_STROKE
} from './mapRenderConstants';
import { blitOrFill, paintOutdoorCorridorTiles, tileDest } from './mapTileBaseRender';

function outdoorFloorFill(seed: number, tx: number, ty: number): string {
    const n = silhouetteNoise(seed, tx, ty);
    if (n > 0.72) return OUTDOOR_FLOOR_SCORCHED;
    if (n > 0.55) return '#445a30';
    return OUTDOOR_FLOOR_FILL;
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
