/** Parchment map tileset: sprite indices and browser loader. */

export const PARCHMENT_TILESET_PATH = '/maps/parchment-tileset.webp';
export const PARCHMENT_SOURCE_TILE_PX = 32;
export const PARCHMENT_TILESET_COLS = 8;
export const PARCHMENT_TILESET_ROWS = 3;

/** Row-major indices — must match scripts/lib/parchmentTileSvgs.ts order. */
export const ParchmentSprite = {
    ParchmentBg: 0,
    Fog: 1,
    Void: 2,
    FloorDungeon: 3,
    FloorDungeonAlt: 4,
    WallDungeon: 5,
    DoorClosed: 6,
    DoorOpen: 7,
    FloorOutdoor: 8,
    FloorOutdoorAlt: 9,
    WallOutdoor: 10,
    FloorCavern: 11,
    WallCavern: 12,
    FloorGrid: 13,
    FloorOutdoorScorched: 14,
    FloorCircle: 15,
    PropRubble: 16,
    PropTable: 17,
    PropTree: 18,
    PropStairs: 19,
    PropWater: 20
} as const;

export type ParchmentSpriteId = (typeof ParchmentSprite)[keyof typeof ParchmentSprite];

export interface ParchmentTileset {
    readonly image: CanvasImageSource;
    readonly sourceTilePx: number;
    readonly cols: number;
    readonly rows: number;
}

export function spriteSourceRect(
    sprite: ParchmentSpriteId,
    cols = PARCHMENT_TILESET_COLS,
    sourceTilePx = PARCHMENT_SOURCE_TILE_PX
): { sx: number; sy: number; sw: number; sh: number } {
    const col = sprite % cols;
    const row = Math.floor(sprite / cols);
    return {
        sx: col * sourceTilePx,
        sy: row * sourceTilePx,
        sw: sourceTilePx,
        sh: sourceTilePx
    };
}

export function blitParchmentSprite(
    ctx: CanvasRenderingContext2D,
    tileset: ParchmentTileset,
    sprite: ParchmentSpriteId,
    destX: number,
    destY: number,
    destSize: number
): void {
    const { sx, sy, sw, sh } = spriteSourceRect(sprite, tileset.cols, tileset.sourceTilePx);
    ctx.drawImage(tileset.image, sx, sy, sw, sh, destX, destY, destSize, destSize);
}

let loadPromise: Promise<ParchmentTileset | null> | null = null;

/** Loads the tileset once; returns null in non-browser environments. */
export function loadParchmentTileset(url = PARCHMENT_TILESET_PATH): Promise<ParchmentTileset | null> {
    if (typeof Image === 'undefined') {
        return Promise.resolve(null);
    }
    if (!loadPromise) {
        loadPromise = new Promise((resolve) => {
            const img = new Image();
            img.decoding = 'async';
            img.onload = () => {
                resolve({
                    image: img,
                    sourceTilePx: PARCHMENT_SOURCE_TILE_PX,
                    cols: PARCHMENT_TILESET_COLS,
                    rows: PARCHMENT_TILESET_ROWS
                });
            };
            img.onerror = () => {
                console.warn('[map] parchment tileset failed to load:', url);
                resolve(null);
            };
            img.src = url;
        });
    }
    return loadPromise;
}

/** Clears cached loader (tests). */
export function resetParchmentTilesetCache(): void {
    loadPromise = null;
}

export function pickDungeonFloorSprite(tx: number, ty: number): ParchmentSpriteId {
    return (tx + ty) % 2 === 0 ? ParchmentSprite.FloorDungeon : ParchmentSprite.FloorDungeonAlt;
}

export function pickOutdoorFloorSprite(
    seed: number,
    tx: number,
    ty: number
): ParchmentSpriteId {
    const n = ((seed * 17 + tx * 31 + ty * 13) % 100) / 100;
    if (n > 0.72) return ParchmentSprite.FloorOutdoorScorched;
    if (n > 0.55) return ParchmentSprite.FloorOutdoorAlt;
    return ParchmentSprite.FloorOutdoor;
}
