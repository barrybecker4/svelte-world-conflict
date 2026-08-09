import {
    Application,
    Container,
    Graphics,
    RenderTexture,
    Sprite,
    Texture,
    TilingSprite
} from 'pixi.js';
import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { isEconomyUpgradeActive } from '$lib/game/constants/researchEligibility';
import { STRUCTURE_TYPES, structureHasAimingTurret, type StructureTypeId } from '$lib/game/constants/structureTypes';
import type { UnitTypeId } from '$lib/game/constants/unitTypes';
import type { StructureState, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { ARENAS } from '$lib/game/maps/arenaDefs';
import { normalizeArenaWater } from '$lib/game/maps/normalizeArena';
import { isPointVisible, type VisionGrid } from '$lib/game/simulation/map/vision';
import { areAllied } from '$lib/game/teams/teams';
import { clampCamera, createCamera, type CameraState } from '$lib/client/camera/camera';
import {
    ART_SCALE,
    drawMine,
    drawStructure,
    drawStructureIcon,
    drawUnit,
    drawUnitIcon
} from '$lib/renderer/art';
import {
    drawBuildBeams,
    drawExplosionRings,
    drawTracers,
    ExplosionGlowPool
} from '$lib/renderer/combatFx';
import { updateExperimentalBodyFx } from '$lib/renderer/experimentalBodyFx';
import { updateStructureOverlay, updateUnitOverlay } from '$lib/renderer/entityOverlays';
import { ProjectileLayer } from '$lib/renderer/projectileLayer';
import { blockedCellRuns, hashString, lerpAngle, terrainObstacleWalkable, waterCellRuns } from '$lib/renderer/renderHelpers';
import { THEMES, type ThemePalette } from '$lib/renderer/themes';
import {
    generateBlockedTexture,
    generateBridgeTexture,
    generateGlowTexture,
    generateGroundTexture,
    generateScorchTexture,
    generateWaterTexture
} from '$lib/renderer/textures';
import { rallyMarkersForSelection } from '$lib/game/ui/rallyPoints';
import { mulberry32 } from '$lib/renderer/noise';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;
/** Below this zoom entities switch to strategic icons. */
const ICON_ZOOM = 0.32;
/** Icons keep at least this many screen pixels of size. */
const ICON_MIN_SCREEN = 10;
const DECAL_RESOLUTION = 0.25;
/** How often fading scorch marks are rebuilt onto the decal texture. */
const SCORCH_REBUILD_MS = 250;

interface ScorchStamp {
    x: number;
    y: number;
    scale: number;
    rotation: number;
    stampedAt: number;
}

const EXPERIMENTAL_UNIT_TYPES = new Set<string>(['plasmaEngine', 'infernalHowitzer', 'stormColossus']);

function experimentalAttackPulseDurationSec(type: string): number {
    return type === 'infernalHowitzer' ? 0.4 : 0.28;
}

interface EntityVisual {
    root: Container;
    detail: Sprite;
    icon: Sprite;
    hpBar: Graphics;
    selection: Graphics;
    extras: Graphics;
    /** Soft bloom for experimental unit cores; null for other entities. */
    bodyGlow: Sprite | null;
    kind: 'unit' | 'structure';
    type: string;
    owner: number;
    /** Extractor / power plant using economy-research art variant. */
    economyUpgraded: boolean;
    /** Interpolation state. */
    prevX: number;
    prevY: number;
    prevHeading: number;
    curX: number;
    curY: number;
    curHeading: number;
    lastTick: number;
    /** Last synced fireCooldown; used to detect experimental attack accents. */
    prevFireCooldown: number;
    /** performance.now()/1000 deadline for experimental attack overlay pulse. */
    attackPulseUntilSec: number;
}

interface Ghost {
    id: string;
    type: StructureTypeId;
    owner: number;
    x: number;
    y: number;
    sprite: Container;
}

export class WarfrontRenderer {
    readonly app = new Application();
    camera: CameraState = createCamera(0, 0, 0.8);

    private state: WarfrontState | null = null;
    private theme!: ThemePalette;
    private localSlot: number | null = null;

    private world = new Container();
    private terrainLayer = new Container();
    private waterTile: TilingSprite | null = null;
    private decalLayer = new Container();
    private mineLayer = new Container();
    private structureLayer = new Container();
    private unitLayer = new Container();
    private projectileContainer = new Container();
    private projectiles = new ProjectileLayer(this.projectileContainer);
    private fxLayer = new Container();
    private fogSprite: Sprite | null = null;
    private overlayLayer = new Container();

    private textureCache = new Map<string, Texture>();
    private visuals = new Map<string, EntityVisual>();
    private ghosts = new Map<string, Ghost>();
    private mineSprites = new Map<string, Container>();
    private fxGraphics = new Graphics();
    private explosionGlowLayer = new Container();
    private explosionGlowPool: ExplosionGlowPool | null = null;
    private rangePreview = new Graphics();
    private placementGhost: Container | null = null;
    private rallyGraphics = new Graphics();

    private decalTexture: RenderTexture | null = null;
    private scorchTexture!: Texture;
    private glowTexture!: Texture;
    private seenExplosions = new Set<string>();
    private scorchStamps: ScorchStamp[] = [];
    private lastScorchRebuildAt = 0;

    private fogCanvas: HTMLCanvasElement | null = null;
    private fogDirty = true;
    private vision: VisionGrid | null = null;

    private lastTickAt = 0;
    /** Last Pixi renderFrame duration (ms); sampled by local perf diagnostics. */
    private lastFrameMs = 0;
    private selectedIds = new Set<string>();
    private colorBySlot = new Map<number, number>();
    private destroyed = false;

    async init(container: HTMLElement, state: WarfrontState, localSlot: number | null): Promise<void> {
        this.localSlot = localSlot;
        const def = ARENAS[state.arena.arenaId];
        this.theme = THEMES[def.theme];

        await this.app.init({
            resizeTo: container,
            antialias: true,
            background: this.theme.void,
            resolution: Math.min(2, globalThis.devicePixelRatio || 1),
            autoDensity: true
        });
        if (this.destroyed) {
            // Component unmounted while Pixi was initializing.
            this.app.destroy(true);
            return;
        }
        container.appendChild(this.app.canvas);

        for (const player of state.players) {
            this.colorBySlot.set(player.slotIndex, parseInt(player.color.slice(1), 16));
        }

        this.scorchTexture = generateScorchTexture();
        this.glowTexture = generateGlowTexture();
        this.explosionGlowPool = new ExplosionGlowPool(this.explosionGlowLayer, this.glowTexture);

        this.buildTerrain(state);
        this.buildMines(state);

        this.world.addChild(this.terrainLayer);
        this.world.addChild(this.decalLayer);
        this.world.addChild(this.mineLayer);
        this.world.addChild(this.rallyGraphics);
        this.world.addChild(this.structureLayer);
        this.world.addChild(this.unitLayer);
        this.world.addChild(this.projectileContainer);
        this.world.addChild(this.fxLayer);
        this.fxLayer.addChild(this.explosionGlowLayer);
        this.fxLayer.addChild(this.fxGraphics);
        this.world.addChild(this.rangePreview);
        this.buildFog(state);
        this.app.stage.addChild(this.world);
        this.app.stage.addChild(this.overlayLayer);

        const spawn = this.findHomePosition(state);
        this.camera = createCamera(spawn.x, spawn.y, 0.8);

        this.setState(state);
        this.app.ticker.add(() => this.renderFrame());
    }

    get viewWidth(): number {
        const renderer = this.app.renderer;
        if (!renderer) throw new Error('WarfrontRenderer: viewWidth before init');
        return renderer.width / renderer.resolution;
    }

    get viewHeight(): number {
        const renderer = this.app.renderer;
        if (!renderer) throw new Error('WarfrontRenderer: viewHeight before init');
        return renderer.height / renderer.resolution;
    }

    getLastFrameMs(): number {
        return this.lastFrameMs;
    }

    private findHomePosition(state: WarfrontState): { x: number; y: number } {
        for (const id of Object.keys(state.structures)) {
            const s = state.structures[id]!;
            if (s.type === 'hq' && s.owner === this.localSlot) return { x: s.x, y: s.y };
        }
        return { x: state.arena.width / 2, y: state.arena.height / 2 };
    }

    // ------------------------------------------------------------------ terrain

    private buildTerrain(state: WarfrontState): void {
        const seedRand = mulberry32(hashString(state.gameId));
        const seed = Math.floor(seedRand() * 1e9);
        const groundTexture = generateGroundTexture(this.theme, seed);
        const blockedTexture = generateBlockedTexture(this.theme, seed + 1);
        const waterTexture = generateWaterTexture(this.theme, seed + 2);
        const bridgeTexture = generateBridgeTexture(this.theme, seed + 3);

        const ground = new TilingSprite({ texture: groundTexture, width: state.arena.width, height: state.arena.height });
        this.terrainLayer.addChild(ground);

        // Subtle grid to help judge distances.
        const grid = new Graphics();
        for (let x = 0; x <= state.arena.cols; x += 4) {
            grid.moveTo(x * CELL, 0).lineTo(x * CELL, state.arena.height);
        }
        for (let y = 0; y <= state.arena.rows; y += 4) {
            grid.moveTo(0, y * CELL).lineTo(state.arena.width, y * CELL);
        }
        grid.stroke({ width: 1, color: 0x000000, alpha: 0.07 });
        this.terrainLayer.addChild(grid);

        // Rivers: tiled flowing texture masked to water cells.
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
        this.terrainLayer.addChild(waterMask);
        this.terrainLayer.addChild(waterTile);
        waterTile.mask = waterMask;
        this.waterTile = waterTile;

        // Wood bridge decks over the river gaps.
        if (arena.bridgeSpans?.length) {
            for (const span of arena.bridgeSpans) {
                const g = new Graphics();
                const hw = span.length / 2;
                const hh = span.width / 2;
                const rail = Math.max(2.5, hh * 0.35);
                // Slightly overhang the dry deck so planks read as sitting on the waterline.
                const over = CELL * 0.15;
                g.rect(-hw - over - 1, -hh - rail, hw * 2 + over * 2 + 2, hh * 2 + rail * 2);
                g.fill({ color: this.theme.bridgeRail, alpha: 0.9 });
                g.rect(-hw - over, -hh, hw * 2 + over * 2, hh * 2);
                g.fill({ texture: bridgeTexture });
                g.rect(-hw - over, -hh - rail, hw * 2 + over * 2, rail);
                g.rect(-hw - over, hh, hw * 2 + over * 2, rail);
                g.fill({ color: this.theme.bridgeRail });
                g.position.set(span.x, span.y);
                g.rotation = span.angle;
                this.terrainLayer.addChild(g);
            }
        }

        // Impassable terrain: natural obstacles only (structure footprints stay pathfinding-blocked).
        const blocked = new Graphics();
        const walkable = terrainObstacleWalkable(state);
        for (const run of blockedCellRuns(walkable, arena.cols, arena.rows)) {
            blocked.rect(run.col * CELL, run.row * CELL, run.widthCells * CELL, CELL);
        }
        blocked.fill({ texture: blockedTexture });
        this.terrainLayer.addChild(blocked);

        // Decal render texture for scorch marks.
        this.decalTexture = RenderTexture.create({
            width: Math.ceil(state.arena.width * DECAL_RESOLUTION),
            height: Math.ceil(state.arena.height * DECAL_RESOLUTION)
        });
        const decalSprite = new Sprite(this.decalTexture);
        decalSprite.scale.set(1 / DECAL_RESOLUTION);
        this.decalLayer.addChild(decalSprite);
    }

    private buildMines(state: WarfrontState): void {
        for (const mine of state.arena.mines) {
            const sprite = drawMine(this.theme.mineColor, this.theme.mineGlow);
            sprite.scale.set(1 / ART_SCALE);
            sprite.position.set(mine.x, mine.y);
            this.mineLayer.addChild(sprite);
            this.mineSprites.set(mine.id, sprite);
        }
    }

    private buildFog(state: WarfrontState): void {
        if (!state.gameplaySettings.fogOfWar || this.localSlot === null) return;
        this.fogCanvas = document.createElement('canvas');
        this.fogCanvas.width = state.arena.cols;
        this.fogCanvas.height = state.arena.rows;
        const texture = Texture.from(this.fogCanvas);
        this.fogSprite = new Sprite(texture);
        this.fogSprite.scale.set(CELL);
        this.fogSprite.alpha = 0.62;
        this.world.addChild(this.fogSprite);
    }

    setVision(vision: VisionGrid | null): void {
        this.vision = vision;
        this.fogDirty = true;
    }

    private updateFog(): void {
        if (!this.fogSprite || !this.fogCanvas || !this.vision || !this.fogDirty) return;
        this.fogDirty = false;
        const ctx = this.fogCanvas.getContext('2d');
        if (!ctx) throw new Error('WarfrontRenderer: 2d context unavailable for fog');
        const image = ctx.createImageData(this.vision.cols, this.vision.rows);
        for (let i = 0; i < this.vision.visible.length; i++) {
            const dark = this.vision.visible[i] === 1 ? 0 : 255;
            image.data[i * 4 + 3] = dark;
        }
        ctx.putImageData(image, 0, 0);
        this.fogSprite.texture.source.update();
    }

    // ------------------------------------------------------------------ entity textures

    private getTexture(
        kind: 'unit' | 'structure',
        type: string,
        owner: number,
        lod: 'detail' | 'icon',
        economyUpgraded = false
    ): Texture {
        const color = this.colorBySlot.get(owner);
        if (color === undefined) {
            throw new Error(`WarfrontRenderer: no team color for slot ${owner}`);
        }
        const upgradeKey = kind === 'structure' && economyUpgraded ? ':eco' : '';
        const key = `${kind}:${type}:${color}:${lod}${upgradeKey}`;
        let texture = this.textureCache.get(key);
        if (!texture) {
            const graphics =
                kind === 'unit'
                    ? lod === 'detail'
                        ? drawUnit(type as UnitTypeId, color)
                        : drawUnitIcon(type as UnitTypeId, color)
                    : lod === 'detail'
                      ? drawStructure(type as StructureTypeId, color, economyUpgraded)
                      : drawStructureIcon(type as StructureTypeId, color, economyUpgraded);
            texture = this.app.renderer.generateTexture({ target: graphics, resolution: 1 });
            graphics.destroy();
            this.textureCache.set(key, texture);
        }
        return texture;
    }

    private structureEconomyUpgraded(s: StructureState): boolean {
        if (s.buildProgress < 1) return false;
        const unlocked = this.state?.research[s.owner]?.unlocked ?? [];
        return isEconomyUpgradeActive(unlocked, s.type);
    }

    // ------------------------------------------------------------------ state sync

    setState(state: WarfrontState): void {
        const prevTick = this.state?.tick ?? -1;
        this.state = state;
        const tickAdvanced = state.tick !== prevTick;
        if (tickAdvanced) {
            this.lastTickAt = performance.now();
            this.fogDirty = true;
        }

        this.syncUnits(state, tickAdvanced);
        this.syncStructures(state, tickAdvanced);
        this.projectiles.sync(state.projectiles);
        this.syncMines(state);
        this.stampNewExplosionDecals(state);
        // Rally can change via setRally without a selection change — refresh every state sync.
        this.updateRallyMarkers();
    }

    private syncUnits(state: WarfrontState, tickAdvanced: boolean): void {
        for (const id of Object.keys(state.units)) {
            const unit = state.units[id]!;
            let visual = this.visuals.get(id);
            if (!visual) {
                visual = this.createVisual(id, 'unit', unit.type, unit.owner, unit.x, unit.y, unit.heading);
            }
            if (tickAdvanced) {
                visual.prevX = visual.curX;
                visual.prevY = visual.curY;
                visual.prevHeading = visual.curHeading;
                visual.curX = unit.x;
                visual.curY = unit.y;
                visual.curHeading = unit.heading;
                visual.lastTick = state.tick;
            }
            if (EXPERIMENTAL_UNIT_TYPES.has(unit.type)) {
                if (unit.fireCooldown > visual.prevFireCooldown) {
                    visual.attackPulseUntilSec =
                        performance.now() * 0.001 + experimentalAttackPulseDurationSec(unit.type);
                }
                visual.prevFireCooldown = unit.fireCooldown;
            }
            this.refreshUnitOverlay(visual, unit);
        }
        for (const [id, visual] of this.visuals) {
            if (visual.kind === 'unit' && !state.units[id]) {
                this.removeVisual(id);
            }
        }
    }

    private syncStructures(state: WarfrontState, tickAdvanced: boolean): void {
        for (const id of Object.keys(state.structures)) {
            const s = state.structures[id]!;
            const economyUpgraded = this.structureEconomyUpgraded(s);
            let visual = this.visuals.get(id);
            if (!visual) {
                visual = this.createVisual(id, 'structure', s.type, s.owner, s.x, s.y, s.heading, economyUpgraded);
            } else if (visual.economyUpgraded !== economyUpgraded) {
                this.applyStructureTextures(visual, economyUpgraded);
            }
            if (tickAdvanced) {
                visual.prevX = visual.curX;
                visual.prevY = visual.curY;
                visual.prevHeading = visual.curHeading;
                visual.curX = s.x;
                visual.curY = s.y;
                visual.curHeading = s.heading;
                visual.lastTick = state.tick;
            } else {
                visual.curX = s.x;
                visual.curY = s.y;
            }
            this.refreshStructureOverlay(visual, s);
            if (tickAdvanced) this.rememberGhost(s);
        }
        for (const [id, visual] of this.visuals) {
            if (visual.kind === 'structure' && !state.structures[id]) {
                this.removeVisual(id);
                this.dropGhost(id);
            }
        }
    }

    private applyStructureTextures(visual: EntityVisual, economyUpgraded: boolean): void {
        visual.economyUpgraded = economyUpgraded;
        visual.detail.texture = this.getTexture('structure', visual.type, visual.owner, 'detail', economyUpgraded);
        visual.icon.texture = this.getTexture('structure', visual.type, visual.owner, 'icon', economyUpgraded);
    }

    private createVisual(
        id: string,
        kind: 'unit' | 'structure',
        type: string,
        owner: number,
        x: number,
        y: number,
        heading: number,
        economyUpgraded = false
    ): EntityVisual {
        const root = new Container();
        const detail = new Sprite(this.getTexture(kind, type, owner, 'detail', economyUpgraded));
        detail.anchor.set(0.5);
        detail.scale.set(1 / ART_SCALE);
        const icon = new Sprite(this.getTexture(kind, type, owner, 'icon', economyUpgraded));
        icon.anchor.set(0.5);
        icon.scale.set(1 / ART_SCALE);
        icon.visible = false;

        const selection = new Graphics();
        selection.visible = false;
        const hpBar = new Graphics();
        hpBar.visible = false;
        const extras = new Graphics();

        let bodyGlow: Sprite | null = null;
        if (kind === 'unit' && EXPERIMENTAL_UNIT_TYPES.has(type)) {
            bodyGlow = new Sprite(this.glowTexture);
            bodyGlow.anchor.set(0.5);
            bodyGlow.blendMode = 'add';
            bodyGlow.visible = false;
        }

        root.addChild(selection);
        root.addChild(detail);
        if (bodyGlow) root.addChild(bodyGlow);
        root.addChild(icon);
        root.addChild(extras);
        root.addChild(hpBar);
        root.position.set(x, y);

        const visual: EntityVisual = {
            root,
            detail,
            icon,
            hpBar,
            selection,
            extras,
            bodyGlow,
            kind,
            type,
            owner,
            economyUpgraded,
            prevX: x,
            prevY: y,
            prevHeading: heading,
            curX: x,
            curY: y,
            curHeading: heading,
            lastTick: this.state?.tick ?? 0,
            prevFireCooldown: 0,
            attackPulseUntilSec: 0
        };
        this.visuals.set(id, visual);
        (kind === 'unit' ? this.unitLayer : this.structureLayer).addChild(root);
        return visual;
    }

    private removeVisual(id: string): void {
        const visual = this.visuals.get(id);
        if (!visual) return;
        visual.root.destroy({ children: true });
        this.visuals.delete(id);
        this.selectedIds.delete(id);
    }

    private refreshUnitOverlay(visual: EntityVisual, unit: UnitState): void {
        updateUnitOverlay(visual, unit, {
            selected: this.selectedIds.has(unit.id),
            unlocked: this.state?.research[unit.owner]?.unlocked ?? []
        });
    }

    private refreshStructureOverlay(visual: EntityVisual, s: StructureState): void {
        updateStructureOverlay(visual, s, {
            selected: this.selectedIds.has(s.id),
            unlocked: this.state?.research[s.owner]?.unlocked ?? []
        });
    }

    private syncMines(state: WarfrontState): void {
        for (const mine of state.arena.mines) {
            const sprite = this.mineSprites.get(mine.id);
            if (sprite) sprite.alpha = mine.extractorId ? 0.25 : 1;
        }
    }

    private stampNewExplosionDecals(state: WarfrontState): void {
        if (!this.decalTexture) return;
        const fadeMs = this.scorchFadeMs(state);
        let addedFading = false;
        for (const explosion of state.explosions) {
            if (this.seenExplosions.has(explosion.id)) continue;
            this.seenExplosions.add(explosion.id);
            const scale =
                (explosion.size === 'large' ? 2.6 : explosion.size === 'medium' ? 1.45 : 1.05) *
                DECAL_RESOLUTION;
            const rotation = (hashString(explosion.id) % 628) / 100;
            if (fadeMs === null) {
                this.renderScorchStamp(explosion.x, explosion.y, scale, rotation, 1, false);
            } else {
                this.scorchStamps.push({
                    x: explosion.x,
                    y: explosion.y,
                    scale,
                    rotation,
                    stampedAt: performance.now()
                });
                addedFading = true;
            }
        }
        if (addedFading && fadeMs !== null) this.rebuildScorchDecals(fadeMs);
        if (this.seenExplosions.size > 4000) this.seenExplosions.clear();
    }

    private scorchFadeMs(state: WarfrontState): number | null {
        const fade =
            state.gameplaySettings.scorchedEarthFade ??
            WARFRONT_CONSTANTS.CONFIG.SCORCHED_EARTH_FADE.default;
        return WARFRONT_CONSTANTS.CONFIG.SCORCHED_EARTH_FADE.durationMs[fade];
    }

    private updateScorchFade(): void {
        const state = this.state;
        if (!state || !this.decalTexture) return;
        const fadeMs = this.scorchFadeMs(state);
        if (fadeMs === null) return;
        const now = performance.now();
        if (now - this.lastScorchRebuildAt < SCORCH_REBUILD_MS) return;
        this.rebuildScorchDecals(fadeMs);
    }

    private rebuildScorchDecals(fadeMs: number): void {
        if (!this.decalTexture) return;
        const now = performance.now();
        this.scorchStamps = this.scorchStamps.filter(s => now - s.stampedAt < fadeMs);
        if (this.scorchStamps.length === 0) {
            this.app.renderer.render({
                container: new Container(),
                target: this.decalTexture,
                clear: true
            });
            this.lastScorchRebuildAt = now;
            return;
        }
        let clear = true;
        for (const stamp of this.scorchStamps) {
            const alpha = Math.max(0, 1 - (now - stamp.stampedAt) / fadeMs);
            this.renderScorchStamp(stamp.x, stamp.y, stamp.scale, stamp.rotation, alpha, clear);
            clear = false;
        }
        this.lastScorchRebuildAt = now;
    }

    private renderScorchStamp(
        x: number,
        y: number,
        scale: number,
        rotation: number,
        alpha: number,
        clear: boolean
    ): void {
        if (!this.decalTexture) return;
        const stamp = new Sprite(this.scorchTexture);
        stamp.anchor.set(0.5);
        stamp.position.set(x * DECAL_RESOLUTION, y * DECAL_RESOLUTION);
        stamp.scale.set(scale);
        stamp.rotation = rotation;
        stamp.alpha = alpha;
        this.app.renderer.render({ container: stamp, target: this.decalTexture, clear });
        stamp.destroy();
    }

    // ------------------------------------------------------------------ selection / previews

    setSelection(ids: Set<string>): void {
        const previous = this.selectedIds;
        this.selectedIds = new Set(ids);
        if (!this.state) return;
        for (const id of new Set([...previous, ...ids])) {
            const unit = this.state.units[id];
            const visual = this.visuals.get(id);
            if (!visual) continue;
            if (unit) this.refreshUnitOverlay(visual, unit);
            else {
                const s = this.state.structures[id];
                if (s) this.refreshStructureOverlay(visual, s);
            }
        }
        this.updateRallyMarkers();
    }

    private updateRallyMarkers(): void {
        this.rallyGraphics.clear();
        if (!this.state) return;
        for (const marker of rallyMarkersForSelection(this.state, this.selectedIds, this.localSlot)) {
            this.rallyGraphics
                .moveTo(marker.fromX, marker.fromY)
                .lineTo(marker.toX, marker.toY)
                .stroke({ width: 1.5, color: 0x86efac, alpha: 0.45 });
            this.rallyGraphics
                .moveTo(marker.toX, marker.toY)
                .lineTo(marker.toX, marker.toY - 16)
                .stroke({ width: 2, color: 0x86efac, alpha: 0.9 });
            this.rallyGraphics
                .poly([marker.toX, marker.toY - 16, marker.toX + 11, marker.toY - 12.5, marker.toX, marker.toY - 9])
                .fill(0x86efac);
        }
    }

    setPlacementPreview(type: StructureTypeId | null, x: number, y: number, valid: boolean): void {
        if (this.placementGhost) {
            this.placementGhost.destroy({ children: true });
            this.placementGhost = null;
        }
        this.rangePreview.clear();
        if (!type || this.localSlot === null) return;

        const def = STRUCTURE_TYPES[type];
        const ghost = new Container();
        const upgraded =
            this.localSlot !== null &&
            isEconomyUpgradeActive(this.state?.research[this.localSlot]?.unlocked ?? [], type);
        const sprite = new Sprite(this.getTexture('structure', type, this.localSlot, 'detail', upgraded));
        sprite.anchor.set(0.5);
        sprite.scale.set(1 / ART_SCALE);
        sprite.alpha = 0.6;
        sprite.tint = valid ? 0xffffff : 0xff6b6b;
        ghost.addChild(sprite);
        const ring = new Graphics();
        ring.circle(0, 0, def.radius + 4).stroke({ width: 2, color: valid ? 0x4ade80 : 0xef4444, alpha: 0.9 });
        if (def.weaponRange > 0) {
            ring.circle(0, 0, def.weaponRange).stroke({ width: 1, color: valid ? 0x4ade80 : 0xef4444, alpha: 0.35 });
        }
        ghost.addChild(ring);
        ghost.position.set(x, y);
        this.world.addChild(ghost);
        this.placementGhost = ghost;
    }

    /** Lasso rectangle in screen space. */
    setLasso(rect: { x: number; y: number; w: number; h: number } | null): void {
        this.overlayLayer.removeChildren().forEach(c => c.destroy());
        if (!rect) return;
        const g = new Graphics();
        g.rect(rect.x, rect.y, rect.w, rect.h)
            .fill({ color: 0x4ade80, alpha: 0.08 })
            .stroke({ width: 1, color: 0x86efac, alpha: 0.9 });
        this.overlayLayer.addChild(g);
    }

    // ------------------------------------------------------------------ frame render

    private renderFrame(): void {
        const frameStart = performance.now();
        const state = this.state;
        if (!state || this.destroyed) return;

        const tickMs = WARFRONT_CONSTANTS.TICK_MS;
        const t = Math.min(1, (performance.now() - this.lastTickAt) / tickMs);
        const iconMode = this.camera.zoom < ICON_ZOOM;
        const fogOn = !!this.fogSprite && this.vision !== null;

        clampCamera(this.camera, state.arena.width, state.arena.height, this.viewWidth, this.viewHeight);
        this.world.scale.set(this.camera.zoom);
        this.world.position.set(
            this.viewWidth / 2 - this.camera.x * this.camera.zoom,
            this.viewHeight / 2 - this.camera.y * this.camera.zoom
        );

        const iconScale = Math.max(1, ICON_MIN_SCREEN / (12 * this.camera.zoom)) / ART_SCALE;
        const nowSec = performance.now() * 0.001;

        // Scroll water texture so rivers read as flowing.
        if (this.waterTile) {
            this.waterTile.tilePosition.x = nowSec * 22;
            this.waterTile.tilePosition.y = nowSec * 14;
        }

        for (const [id, visual] of this.visuals) {
            const x = visual.prevX + (visual.curX - visual.prevX) * t;
            const y = visual.prevY + (visual.curY - visual.prevY) * t;
            visual.root.position.set(x, y);

            if (visual.kind === 'unit' || (visual.kind === 'structure' && structureHasAimingTurret(visual.type as StructureTypeId))) {
                const heading = lerpAngle(visual.prevHeading, visual.curHeading, t);
                visual.detail.rotation = heading;
            }

            visual.detail.visible = !iconMode;
            visual.icon.visible = iconMode;
            if (iconMode) visual.icon.scale.set(iconScale);

            // Fog: hide hostile entities outside vision (allies share vision).
            if (
                fogOn &&
                this.localSlot !== null &&
                !areAllied(state, visual.owner, this.localSlot)
            ) {
                const visible = isPointVisible(this.vision!, visual.curX, visual.curY);
                visual.root.visible = visible;
            } else {
                visual.root.visible = true;
            }

            if (visual.kind === 'unit' && EXPERIMENTAL_UNIT_TYPES.has(visual.type)) {
                const duration = experimentalAttackPulseDurationSec(visual.type);
                const remaining = visual.attackPulseUntilSec - nowSec;
                const attackPulse = remaining > 0 ? Math.min(1, remaining / duration) : 0;
                updateExperimentalBodyFx(id, visual, nowSec, iconMode, attackPulse);
            }
        }

        this.renderGhosts(fogOn);
        this.projectiles.render(state.projectiles, t, iconMode);
        this.renderFx(state, t, iconMode, fogOn);
        this.updateScorchFade();
        this.updateFog();
        this.lastFrameMs = performance.now() - frameStart;
    }

    private renderGhosts(fogOn: boolean): void {
        for (const ghost of this.ghosts.values()) {
            if (!fogOn) {
                ghost.sprite.visible = false;
                continue;
            }
            const liveVisible = this.visuals.get(ghost.id)?.root.visible ?? false;
            ghost.sprite.visible = !liveVisible;
        }
    }

    private rememberGhost(s: StructureState): void {
        if (
            !this.fogSprite ||
            this.localSlot === null ||
            areAllied(this.state!, s.owner, this.localSlot)
        ) {
            return;
        }
        if (!this.vision || !isPointVisible(this.vision, s.x, s.y)) return;
        if (this.ghosts.has(s.id)) return;
        const sprite = new Container();
        const image = new Sprite(
            this.getTexture('structure', s.type, s.owner, 'detail', this.structureEconomyUpgraded(s))
        );
        image.anchor.set(0.5);
        image.scale.set(1 / ART_SCALE);
        image.alpha = 0.4;
        image.tint = 0x8899aa;
        sprite.addChild(image);
        sprite.position.set(s.x, s.y);
        sprite.visible = false;
        this.structureLayer.addChild(sprite);
        this.ghosts.set(s.id, { id: s.id, type: s.type, owner: s.owner, x: s.x, y: s.y, sprite });
    }

    private dropGhost(id: string): void {
        const ghost = this.ghosts.get(id);
        if (!ghost) return;
        ghost.sprite.destroy({ children: true });
        this.ghosts.delete(id);
    }

    /** Drop fog memory of enemy buildings (e.g. when the match ends). */
    clearGhosts(): void {
        for (const ghost of this.ghosts.values()) {
            ghost.sprite.destroy({ children: true });
        }
        this.ghosts.clear();
    }

    private interpolatedEntityPos(
        id: string,
        x: number,
        y: number,
        t: number
    ): { x: number; y: number } {
        const visual = this.visuals.get(id);
        if (!visual) return { x, y };
        return {
            x: visual.prevX + (visual.curX - visual.prevX) * t,
            y: visual.prevY + (visual.curY - visual.prevY) * t
        };
    }

    private renderFx(state: WarfrontState, t: number, iconMode: boolean, fogOn: boolean): void {
        const g = this.fxGraphics;
        g.clear();
        const fog = { fogOn, vision: this.vision, localSlot: this.localSlot };
        drawBuildBeams(g, state, {
            ...fog,
            t,
            iconMode,
            nowSec: performance.now() * 0.001,
            resolvePos: (id, x, y) => this.interpolatedEntityPos(id, x, y, t)
        });
        drawTracers(g, state.tracers, { ...fog, iconMode });
        this.explosionGlowPool?.sync(state.explosions);
        drawExplosionRings(g, state.explosions);
    }

    destroy(): void {
        this.destroyed = true;
        this.explosionGlowPool?.clear();
        this.projectiles.destroy();
        if (this.app.renderer) {
            this.app.destroy(true, { children: true, texture: true });
        }
    }
}
