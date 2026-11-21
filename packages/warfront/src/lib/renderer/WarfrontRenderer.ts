import { Application, Container, Graphics, RenderTexture, Sprite, Texture, TilingSprite } from 'pixi.js';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { isEconomyUpgradeActive } from '#lib/game/constants/researchEligibility.js';
import { STRUCTURE_TYPES, structureHasAimingTurret, type StructureTypeId } from '#lib/game/constants/structureTypes.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { ARENAS } from '#lib/game/maps/arenaDefs.js';
import { isPointVisible, type VisionGrid } from '#lib/game/simulation/map/vision.js';
import { areAllied } from '#lib/game/teams/teams.js';
import { clampCamera, createCamera, type CameraState } from '#lib/client/camera/camera.js';
import { ART_SCALE, drawMine } from '#lib/renderer/terrain/mineArt.js';
import { drawBuildBeams, drawTracers, ExplosionGlowPool, ExplosionSpritePool } from '#lib/renderer/fx/combatFx.js';
import { updateEconomyIdleFx } from '#lib/renderer/fx/economyIdleFx.js';
import {
    economyStructureGlowStyle,
    syncEconomyUpgradeFx,
    updateEconomyUpgradeFx
} from '#lib/renderer/fx/economyUpgradeFx.js';
import { updateExperimentalBodyFx } from '#lib/renderer/fx/experimentalBodyFx.js';
import { updateStructureOverlay, updateUnitOverlay } from '#lib/renderer/fx/entityOverlays.js';
import { ProjectileLayer } from '#lib/renderer/fx/projectileLayer.js';
import { phaseOffset } from '#lib/renderer/fx/phaseOffset.js';
import { hashString, lerpAngle } from '#lib/renderer/helpers/renderHelpers.js';
import { generateGlowTexture, generateScorchTexture } from '#lib/renderer/terrain/textures.js';
import { committedOrderPaths, type CommittedOrderPath, type OrderPathPreview } from '#lib/game/ui/orderPathFeedback.js';
import { rallyMarkersForSelection } from '#lib/game/ui/rallyPoints.js';
import { loadWarfrontArt, structureGlowTexture, warmExplosionFrames } from '#lib/renderer/assets/spriteAssets.js';
import { THEMES, type ThemePalette } from '#lib/renderer/terrain/themes.js';
import {
    advanceEntityPose,
    buildBodySprites,
    createEntityVisual,
    interpolatedPos,
    type EntityVisual
} from '#lib/renderer/core/entityVisual.js';
import {
    experimentalAttackPulseDurationSec,
    isExperimentalUnitType,
    shouldTriggerAttackPulse
} from '#lib/renderer/core/experimentalUnits.js';
import {
    filterLiveScorchStamps,
    pruneSeenExplosions,
    scorchFadeAlpha,
    scorchStampScale,
    type ScorchStamp
} from '#lib/renderer/core/scorchDecals.js';
import { ghostSpriteVisible, shouldDropGhostOnStructureGone } from '#lib/renderer/core/fogGhosts.js';
import { buildWorldTerrain } from '#lib/renderer/terrain/buildWorldTerrain.js';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;
/** Below this zoom entities switch to strategic icons. */
const ICON_ZOOM = 0.32;
/** Rebuild fading scorch texture at most this often. */
const SCORCH_REBUILD_MS = 250;
/** Cap live fading stamps so rebuild cost and GPU work stay bounded. */
const MAX_SCORCH_STAMPS = 96;
/** Permanent ('never' fade) stamps kept so the decal texture can be repainted after GPU context loss. */
const MAX_PERMANENT_SCORCH_STAMPS = 1024;
/** Recreate shared FX Graphics this often so Pixi clear/redraw cannot unbounded-grow buffers. */
const FX_GRAPHICS_RECYCLE_MS = 2_000;
/** Icons keep at least this many screen pixels of size. */
const ICON_MIN_SCREEN = 10;
const DECAL_RESOLUTION = 0.25;
/** Move routes, distinct from the green factory rally line. */
const MOVE_ROUTE_COLOR = 0x38bdf8;
/** Attack-move routes and the armed hover preview. */
const ATTACK_MOVE_ROUTE_COLOR = 0xfb923c;
/** Quiet trace: readable over fog and rock, not a neon overlay. */
const ROUTE_STROKE_WIDTH = 1.5;
const ROUTE_STROKE_ALPHA = 0.5;
const ROUTE_MARK_RADIUS = 4;
const ROUTE_MARK_ALPHA = 0.65;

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

    private visuals = new Map<string, EntityVisual>();
    private ghosts = new Map<string, Ghost>();
    private mineSprites = new Map<string, Container>();
    private fxGraphics = new Graphics();
    private explosionGlowLayer = new Container();
    private explosionSpriteLayer = new Container();
    private explosionGlowPool: ExplosionGlowPool | null = null;
    private explosionSpritePool: ExplosionSpritePool | null = null;
    private rangePreview = new Graphics();
    private placementGhost: Container | null = null;
    private rallyGraphics = new Graphics();
    private orderPathGraphics = new Graphics();
    private orderPathPreview: OrderPathPreview | null = null;

    private decalTexture: RenderTexture | null = null;
    private scorchTexture!: Texture;
    private glowTexture!: Texture;
    private structureGlowTex!: Texture;
    private seenExplosions = new Set<string>();
    private scorchStamps: ScorchStamp[] = [];
    private permanentScorchStamps: ScorchStamp[] = [];
    /** Set when the WebGL context is restored: render-texture contents are lost and must be repainted. */
    private decalRepaintNeeded = false;
    private readonly onContextRestored = (): void => {
        this.decalRepaintNeeded = true;
    };
    private lastScorchRebuildAt = 0;
    private lastFxGraphicsRecycleAt = 0;
    /** Empty container reused when clearing the fading scorch render-texture. */
    private readonly emptyScorchClear = new Container();
    /** Batch container for fading scorch stamps (single GPU render per rebuild). */
    private readonly scorchBatch = new Container();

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

        const hostedCanvas = container.querySelector('canvas');
        await this.app.init({
            ...(hostedCanvas ? { canvas: hostedCanvas } : {}),
            resizeTo: container,
            antialias: true,
            background: this.theme.void,
            resolution: Math.min(2, globalThis.devicePixelRatio || 1),
            autoDensity: true
        });
        if (this.destroyed) {
            this.app.destroy(true);
            return;
        }
        container.appendChild(this.app.canvas);
        this.app.canvas.addEventListener('webglcontextrestored', this.onContextRestored);

        await loadWarfrontArt();
        if (this.destroyed) {
            this.app.destroy(true);
            return;
        }
        warmExplosionFrames();

        for (const player of state.players) {
            this.colorBySlot.set(player.slotIndex, parseInt(player.color.slice(1), 16));
        }

        this.scorchTexture = generateScorchTexture();
        this.glowTexture = generateGlowTexture();
        this.structureGlowTex = structureGlowTexture();
        this.explosionGlowPool = new ExplosionGlowPool(this.explosionGlowLayer, this.glowTexture);
        this.explosionSpritePool = new ExplosionSpritePool(this.explosionSpriteLayer);

        const built = buildWorldTerrain(this.terrainLayer, this.decalLayer, state, this.theme, DECAL_RESOLUTION);
        this.waterTile = built.waterTile;
        this.decalTexture = built.decalTexture;
        this.buildMines(state);

        this.world.addChild(this.terrainLayer);
        this.world.addChild(this.decalLayer);
        this.world.addChild(this.mineLayer);
        this.world.addChild(this.explosionGlowLayer);
        this.world.addChild(this.explosionSpriteLayer);
        this.world.addChild(this.rallyGraphics);
        this.world.addChild(this.structureLayer);
        this.world.addChild(this.unitLayer);
        this.world.addChild(this.projectileContainer);
        this.world.addChild(this.fxLayer);
        this.fxLayer.addChild(this.fxGraphics);
        this.world.addChild(this.rangePreview);
        this.buildFog(state);
        this.world.addChild(this.orderPathGraphics);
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

    private teamColor(owner: number): number {
        const color = this.colorBySlot.get(owner);
        if (color === undefined) {
            throw new Error(`WarfrontRenderer: no team color for slot ${owner}`);
        }
        return color;
    }

    private structureEconomyUpgraded(s: StructureState): boolean {
        if (s.buildProgress < 1) return false;
        const unlocked = this.state?.research[s.owner]?.unlocked ?? [];
        return isEconomyUpgradeActive(unlocked, s.type);
    }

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
        this.updateRallyMarkers();
        this.drawOrderPaths();
    }

    private syncUnits(state: WarfrontState, tickAdvanced: boolean): void {
        for (const id of Object.keys(state.units)) {
            const unit = state.units[id]!;
            let visual = this.visuals.get(id);
            if (!visual) {
                visual = this.createVisual(id, 'unit', unit.type, unit.owner, unit.x, unit.y, unit.heading);
            }
            advanceEntityPose(visual, unit.x, unit.y, unit.heading, tickAdvanced);
            if (isExperimentalUnitType(unit.type)) {
                if (shouldTriggerAttackPulse(visual.prevFireCooldown, unit.fireCooldown)) {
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
        const fogOn = !!this.fogSprite;
        for (const id of Object.keys(state.structures)) {
            const s = state.structures[id]!;
            const economyUpgraded = this.structureEconomyUpgraded(s);
            let visual = this.visuals.get(id);
            if (!visual) {
                visual = this.createVisual(id, 'structure', s.type, s.owner, s.x, s.y, s.heading, economyUpgraded);
            } else if (visual.economyUpgraded !== economyUpgraded) {
                syncEconomyUpgradeFx(visual, economyUpgraded, this.structureGlowTex);
            }
            advanceEntityPose(visual, s.x, s.y, s.heading, tickAdvanced);
            this.refreshStructureOverlay(visual, s);
            if (tickAdvanced) this.rememberGhost(s);
        }
        for (const [id, visual] of this.visuals) {
            if (visual.kind === 'structure' && !state.structures[id]) {
                const ghost = this.ghosts.get(id);
                if (ghost && shouldDropGhostOnStructureGone(fogOn, this.vision, ghost.x, ghost.y)) {
                    this.dropGhost(id);
                }
                this.removeVisual(id);
            }
        }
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
        return createEntityVisual(
            {
                id,
                kind,
                type,
                owner,
                x,
                y,
                heading,
                teamColor: this.teamColor(owner),
                economyUpgraded,
                glowTexture: this.glowTexture,
                structureGlowTex: this.structureGlowTex,
                unitLayer: this.unitLayer,
                structureLayer: this.structureLayer
            },
            this.visuals
        );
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
            const scale = scorchStampScale(explosion.size, DECAL_RESOLUTION);
            const rotation = (hashString(explosion.id) % 628) / 100;
            const stamp = { x: explosion.x, y: explosion.y, scale, rotation, stampedAt: performance.now() };
            if (fadeMs === null) {
                this.renderScorchStamp(stamp);
                this.permanentScorchStamps.push(stamp);
            } else {
                this.scorchStamps.push(stamp);
                addedFading = true;
            }
        }
        if (this.permanentScorchStamps.length > MAX_PERMANENT_SCORCH_STAMPS) {
            this.permanentScorchStamps.splice(0, this.permanentScorchStamps.length - MAX_PERMANENT_SCORCH_STAMPS);
        }
        if (this.scorchStamps.length > MAX_SCORCH_STAMPS) {
            this.scorchStamps.splice(0, this.scorchStamps.length - MAX_SCORCH_STAMPS);
            addedFading = true;
        }
        if (addedFading && fadeMs !== null) this.rebuildScorchDecals(fadeMs);
        pruneSeenExplosions(this.seenExplosions, state.explosions);
    }

    private scorchFadeMs(state: WarfrontState): number | null {
        const fade = state.gameplaySettings.scorchedEarthFade ?? WARFRONT_CONSTANTS.CONFIG.SCORCHED_EARTH_FADE.default;
        return WARFRONT_CONSTANTS.CONFIG.SCORCHED_EARTH_FADE.durationMs[fade];
    }

    private updateScorchFade(): void {
        const state = this.state;
        if (!state || !this.decalTexture) return;
        const fadeMs = this.scorchFadeMs(state);
        if (this.decalRepaintNeeded) {
            this.decalRepaintNeeded = false;
            if (fadeMs === null) this.repaintPermanentScorch();
            else this.rebuildScorchDecals(fadeMs);
            return;
        }
        if (fadeMs === null) return;
        const now = performance.now();
        if (now - this.lastScorchRebuildAt < SCORCH_REBUILD_MS) return;
        this.rebuildScorchDecals(fadeMs);
    }

    private rebuildScorchDecals(fadeMs: number): void {
        if (!this.decalTexture) return;
        const now = performance.now();
        this.scorchStamps = filterLiveScorchStamps(this.scorchStamps, now, fadeMs);
        if (this.scorchStamps.length > MAX_SCORCH_STAMPS) {
            this.scorchStamps.splice(0, this.scorchStamps.length - MAX_SCORCH_STAMPS);
        }
        if (this.scorchStamps.length === 0) {
            this.app.renderer.render({
                container: this.emptyScorchClear,
                target: this.decalTexture,
                clear: true
            });
            this.lastScorchRebuildAt = now;
            return;
        }
        // Single batched render — avoid N× renderer.render (was causing 100–250ms frames).
        this.scorchBatch.removeChildren().forEach(c => c.destroy());
        for (const stamp of this.scorchStamps) {
            const sprite = this.scorchSprite(stamp);
            sprite.alpha = scorchFadeAlpha(stamp.stampedAt, now, fadeMs);
            this.scorchBatch.addChild(sprite);
        }
        this.app.renderer.render({
            container: this.scorchBatch,
            target: this.decalTexture,
            clear: true
        });
        this.scorchBatch.removeChildren().forEach(c => c.destroy());
        this.lastScorchRebuildAt = now;
    }

    private repaintPermanentScorch(): void {
        if (!this.decalTexture) return;
        this.scorchBatch.removeChildren().forEach(c => c.destroy());
        for (const stamp of this.permanentScorchStamps) {
            this.scorchBatch.addChild(this.scorchSprite(stamp));
        }
        this.app.renderer.render({ container: this.scorchBatch, target: this.decalTexture, clear: true });
        this.scorchBatch.removeChildren().forEach(c => c.destroy());
    }

    private renderScorchStamp(stamp: ScorchStamp): void {
        if (!this.decalTexture) return;
        const sprite = this.scorchSprite(stamp);
        this.app.renderer.render({ container: sprite, target: this.decalTexture, clear: false });
        sprite.destroy();
    }

    private scorchSprite(stamp: ScorchStamp): Sprite {
        const sprite = new Sprite(this.scorchTexture);
        sprite.anchor.set(0.5);
        sprite.position.set(stamp.x * DECAL_RESOLUTION, stamp.y * DECAL_RESOLUTION);
        sprite.scale.set(stamp.scale);
        sprite.rotation = stamp.rotation;
        return sprite;
    }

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
        this.drawOrderPaths();
    }

    /** Hover polyline while attack-move is armed. Null clears it. */
    setOrderPathPreview(preview: OrderPathPreview | null): void {
        this.orderPathPreview = preview;
        this.drawOrderPaths();
    }

    private drawOrderPaths(): void {
        this.orderPathGraphics.clear();
        if (!this.state) return;
        for (const line of committedOrderPaths(this.state, this.selectedIds, this.localSlot)) {
            this.strokeRoute(line.points, this.routeColor(line.kind));
            this.markDestination(line.destination, this.routeColor(line.kind));
        }
        if (!this.orderPathPreview || this.orderPathPreview.points.length === 0) return;
        this.strokeRoute(this.orderPathPreview.points, ATTACK_MOVE_ROUTE_COLOR);
        const hoverEnd = this.orderPathPreview.points[this.orderPathPreview.points.length - 1]!;
        this.markDestination(hoverEnd, ATTACK_MOVE_ROUTE_COLOR);
    }

    private routeColor(kind: CommittedOrderPath['kind']): number {
        return kind === 'attackMove' ? ATTACK_MOVE_ROUTE_COLOR : MOVE_ROUTE_COLOR;
    }

    private strokeRoute(points: Array<{ x: number; y: number }>, color: number): void {
        if (points.length < 2) return;
        let path = this.orderPathGraphics.moveTo(points[0]!.x, points[0]!.y);
        for (let i = 1; i < points.length; i++) {
            path = path.lineTo(points[i]!.x, points[i]!.y);
        }
        path.stroke({
            width: ROUTE_STROKE_WIDTH,
            color,
            alpha: ROUTE_STROKE_ALPHA,
            cap: 'butt',
            join: 'bevel'
        });
    }

    private markDestination(point: { x: number; y: number }, color: number): void {
        this.orderPathGraphics.circle(point.x, point.y, ROUTE_MARK_RADIUS).fill({ color, alpha: ROUTE_MARK_ALPHA });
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
        const body = buildBodySprites('structure', type, this.teamColor(this.localSlot));
        body.icon.destroy({ children: true });
        body.detail.alpha = 0.6;
        if (!valid) {
            body.base.tint = 0xff6b6b;
            body.accent.tint = 0xff6b6b;
        }
        ghost.addChild(body.detail);
        const ring = new Graphics();
        ring.circle(0, 0, def.radius + 4).stroke({ width: 2, color: valid ? 0x4ade80 : 0xef4444, alpha: 0.9 });
        if (def.weaponRange > 0) {
            ring.circle(0, 0, def.weaponRange).stroke({
                width: 1,
                color: valid ? 0x4ade80 : 0xef4444,
                alpha: 0.35
            });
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

        const nowSec = performance.now() * 0.001;

        if (this.waterTile) {
            this.waterTile.tilePosition.x = nowSec * 22;
            this.waterTile.tilePosition.y = nowSec * 14;
        }

        for (const [id, visual] of this.visuals) {
            this.updateEntityFrame(id, visual, state, t, iconMode, fogOn, nowSec);
        }

        this.renderGhosts(fogOn);
        const fog = { fogOn, vision: this.vision };
        this.projectiles.render(state.projectiles, t, iconMode, fog);
        this.renderFx(state, t, iconMode, fogOn);
        this.updateScorchFade();
        this.updateFog();
        this.lastFrameMs = performance.now() - frameStart;
    }

    private updateEntityFrame(
        id: string,
        visual: EntityVisual,
        state: WarfrontState,
        t: number,
        iconMode: boolean,
        fogOn: boolean,
        nowSec: number
    ): void {
        const x = visual.prevX + (visual.curX - visual.prevX) * t;
        const y = visual.prevY + (visual.curY - visual.prevY) * t;
        visual.root.position.set(x, y);

        if (
            visual.kind === 'unit' ||
            (visual.kind === 'structure' && structureHasAimingTurret(visual.type as StructureTypeId))
        ) {
            const heading = lerpAngle(visual.prevHeading, visual.curHeading, t);
            visual.detail.rotation = heading;
            visual.icon.rotation = heading;
        }

        visual.detail.visible = !iconMode;
        visual.icon.visible = iconMode;
        visual.underlay.visible = !iconMode;
        if (iconMode) {
            const screenR = visual.radius * this.camera.zoom;
            const boost = Math.max(1, ICON_MIN_SCREEN / Math.max(1, screenR * 2));
            visual.icon.scale.set(boost);
        } else {
            visual.icon.scale.set(1);
        }

        if (visual.structureGlow && visual.detail.visible) {
            const phase = phaseOffset(id);
            const pulse = 0.18 + 0.14 * (0.5 + 0.5 * Math.sin(nowSec * 2.4 + phase));
            const style = economyStructureGlowStyle(visual.type, visual.economyUpgraded);
            visual.structureGlow.alpha = pulse * style.alphaMul;
            visual.structureGlow.visible = true;
        } else if (visual.structureGlow) {
            visual.structureGlow.visible = false;
        }

        if (fogOn && this.localSlot !== null && !areAllied(state, visual.owner, this.localSlot)) {
            visual.root.visible = isPointVisible(this.vision!, x, y);
        } else {
            visual.root.visible = true;
        }

        if (visual.economyIdleFx) {
            const structure = state.structures[id];
            const active = !!structure && structure.buildProgress >= 1;
            updateEconomyIdleFx(id, visual, nowSec, iconMode, active);
        }

        if (visual.economyUpgradeFx) {
            updateEconomyUpgradeFx(id, visual, nowSec, iconMode);
        }

        if (visual.kind === 'unit' && isExperimentalUnitType(visual.type)) {
            const duration = experimentalAttackPulseDurationSec(visual.type);
            const remaining = visual.attackPulseUntilSec - nowSec;
            const attackPulse = remaining > 0 ? Math.min(1, remaining / duration) : 0;
            updateExperimentalBodyFx(id, visual, nowSec, iconMode, attackPulse);
        }
    }

    private renderGhosts(fogOn: boolean): void {
        for (const ghost of this.ghosts.values()) {
            const liveVisible = this.visuals.get(ghost.id)?.root.visible ?? false;
            ghost.sprite.visible = ghostSpriteVisible(fogOn, liveVisible);
        }
    }

    private rememberGhost(s: StructureState): void {
        if (!this.fogSprite || this.localSlot === null || areAllied(this.state!, s.owner, this.localSlot)) {
            return;
        }
        if (!this.vision || !isPointVisible(this.vision, s.x, s.y)) return;
        if (this.ghosts.has(s.id)) return;
        const sprite = new Container();
        const body = buildBodySprites('structure', s.type, this.teamColor(s.owner));
        body.icon.destroy({ children: true });
        body.detail.alpha = 0.4;
        body.base.tint = 0x8899aa;
        body.accent.tint = 0x8899aa;
        body.damage.visible = false;
        sprite.addChild(body.detail);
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

    private renderFx(state: WarfrontState, t: number, iconMode: boolean, fogOn: boolean): void {
        const now = performance.now();
        if (now - this.lastFxGraphicsRecycleAt >= FX_GRAPHICS_RECYCLE_MS) {
            this.fxLayer.removeChild(this.fxGraphics);
            this.fxGraphics.destroy();
            this.fxGraphics = new Graphics();
            this.fxLayer.addChild(this.fxGraphics);
            this.lastFxGraphicsRecycleAt = now;
        }
        const g = this.fxGraphics;
        g.clear();
        const fog = { fogOn, vision: this.vision, localSlot: this.localSlot };
        drawBuildBeams(g, state, {
            ...fog,
            iconMode,
            nowSec: now * 0.001,
            resolvePos: (id, x, y) => interpolatedPos(this.visuals.get(id), x, y, t)
        });
        drawTracers(g, state.tracers, { ...fog, iconMode });
        const explosionFog = { fogOn, vision: this.vision };
        this.explosionGlowPool?.sync(state.explosions, explosionFog);
        this.explosionSpritePool?.sync(state.explosions, explosionFog);
    }

    destroy(): void {
        this.destroyed = true;
        this.explosionGlowPool?.clear();
        this.explosionSpritePool?.clear();
        this.projectiles.destroy();
        if (this.app.renderer) {
            this.app.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
            this.app.destroy(true, { children: true, texture: true });
        }
    }
}
