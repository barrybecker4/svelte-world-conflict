import { Container, Graphics, RenderTexture, Sprite, TilingSprite, type Texture } from 'pixi.js';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { normalizeArenaWater } from '#lib/game/maps/normalizeArena.js';
import { blockedCellRuns, hashString, terrainObstacleWalkable, waterCellRuns } from '#lib/renderer/helpers/renderHelpers.js';
import { mulberry32 } from '#lib/renderer/terrain/noise.js';
import {
    generateBlockedTexture,
    generateBridgeTexture,
    generateGroundTexture,
    generateWaterTexture
} from '#lib/renderer/terrain/textures.js';
import type { ThemePalette } from '#lib/renderer/terrain/themes.js';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;

export interface BuiltTerrain {
    waterTile: TilingSprite;
    decalTexture: RenderTexture;
}

function addGrid(layer: Container, state: WarfrontState): void {
    const grid = new Graphics();
    for (let x = 0; x <= state.arena.cols; x += 4) {
        grid.moveTo(x * CELL, 0).lineTo(x * CELL, state.arena.height);
    }
    for (let y = 0; y <= state.arena.rows; y += 4) {
        grid.moveTo(0, y * CELL).lineTo(state.arena.width, y * CELL);
    }
    grid.stroke({ width: 1, color: 0x000000, alpha: 0.07 });
    layer.addChild(grid);
}

function addWater(
    layer: Container,
    state: WarfrontState,
    waterTexture: Texture
): TilingSprite {
    const arena = state.arena;
    const waterGrid = normalizeArenaWater(arena);
    const waterMask = new Graphics();
    for (const run of waterCellRuns(waterGrid, arena.cols, arena.rows)) {
        waterMask.rect(run.col * CELL, run.row * CELL, run.widthCells * CELL, CELL);
    }
    waterMask.fill({ color: 0xffffff });
    const waterTile = new TilingSprite({
        texture: waterTexture,
        width: state.arena.width,
        height: state.arena.height
    });
    layer.addChild(waterMask);
    layer.addChild(waterTile);
    waterTile.mask = waterMask;
    return waterTile;
}

function addBridges(
    layer: Container,
    state: WarfrontState,
    theme: ThemePalette,
    bridgeTexture: Texture
): void {
    const spans = state.arena.bridgeSpans;
    if (!spans?.length) return;
    for (const span of spans) {
        const g = new Graphics();
        const hw = span.length / 2;
        const hh = span.width / 2;
        const rail = Math.max(2.5, hh * 0.35);
        const over = CELL * 0.15;
        g.rect(-hw - over - 1, -hh - rail, hw * 2 + over * 2 + 2, hh * 2 + rail * 2);
        g.fill({ color: theme.bridgeRail, alpha: 0.9 });
        g.rect(-hw - over, -hh, hw * 2 + over * 2, hh * 2);
        g.fill({ texture: bridgeTexture });
        g.rect(-hw - over, -hh - rail, hw * 2 + over * 2, rail);
        g.rect(-hw - over, hh, hw * 2 + over * 2, rail);
        g.fill({ color: theme.bridgeRail });
        g.position.set(span.x, span.y);
        g.rotation = span.angle;
        layer.addChild(g);
    }
}

function addBlocked(layer: Container, state: WarfrontState, blockedTexture: Texture): void {
    const blocked = new Graphics();
    const walkable = terrainObstacleWalkable(state);
    for (const run of blockedCellRuns(walkable, state.arena.cols, state.arena.rows)) {
        blocked.rect(run.col * CELL, run.row * CELL, run.widthCells * CELL, CELL);
    }
    blocked.fill({ texture: blockedTexture });
    layer.addChild(blocked);
}

export function buildWorldTerrain(
    terrainLayer: Container,
    decalLayer: Container,
    state: WarfrontState,
    theme: ThemePalette,
    decalResolution: number
): BuiltTerrain {
    const seedRand = mulberry32(hashString(state.gameId));
    const seed = Math.floor(seedRand() * 1e9);
    const groundTexture = generateGroundTexture(theme, seed);
    const blockedTexture = generateBlockedTexture(theme, seed + 1);
    const waterTexture = generateWaterTexture(theme, seed + 2);
    const bridgeTexture = generateBridgeTexture(theme, seed + 3);

    const ground = new TilingSprite({
        texture: groundTexture,
        width: state.arena.width,
        height: state.arena.height
    });
    terrainLayer.addChild(ground);
    addGrid(terrainLayer, state);
    const waterTile = addWater(terrainLayer, state, waterTexture);
    addBridges(terrainLayer, state, theme, bridgeTexture);
    addBlocked(terrainLayer, state, blockedTexture);

    const decalTexture = RenderTexture.create({
        width: Math.ceil(state.arena.width * decalResolution),
        height: Math.ceil(state.arena.height * decalResolution)
    });
    const decalSprite = new Sprite(decalTexture);
    decalSprite.scale.set(1 / decalResolution);
    decalLayer.addChild(decalSprite);

    return { waterTile, decalTexture };
}
