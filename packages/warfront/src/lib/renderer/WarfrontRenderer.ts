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
import { isEconomyUpgradeActive } from '$lib/game/constants/researchProjects';
import { STRUCTURE_TYPES, structureHasAimingTurret, type StructureTypeId } from '$lib/game/constants/structureTypes';
import { UNIT_TYPES, type UnitTypeId } from '$lib/game/constants/unitTypes';
import { effectiveStructureMaxHp, effectiveUnitMaxHp } from '$lib/game/research/researchEffects';
import type { StructureState, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { ARENAS } from '$lib/game/maps/arenaDefs';
import { normalizeArenaWalkable } from '$lib/game/maps/normalizeArena';
import { isPointVisible, type VisionGrid } from '$lib/game/simulation/vision';
import { clampCamera, createCamera, type CameraState } from '$lib/client/camera/camera';
import {
    ART_SCALE,
    drawMine,
    drawStructure,
    drawStructureIcon,
    drawUnit,
    drawUnitIcon
} from '$lib/renderer/art';
import { THEMES, type ThemePalette } from '$lib/renderer/themes';
import {
    generateBlockedTexture,
    generateGlowTexture,
    generateGroundTexture,
    generateScorchTexture
} from '$lib/renderer/textures';
import { rallyMarkersForSelection } from '$lib/game/ui/rallyPoints';
import { mulberry32 } from '$lib/renderer/noise';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;
/** Below this zoom entities switch to strategic icons. */
const ICON_ZOOM = 0.32;
/** Icons keep at least this many screen pixels of size. */
const ICON_MIN_SCREEN = 10;
const DECAL_RESOLUTION = 0.25;

const EXPERIMENTAL_UNIT_TYPES = new Set<string>(['plasmaEngine', 'infernalHowitzer', 'stormColossus']);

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
    private decalLayer = new Container();
    private mineLayer = new Container();
    private structureLayer = new Container();
    private unitLayer = new Container();
    private projectileLayer = new Container();
    private fxLayer = new Container();
    private fogSprite: Sprite | null = null;
    private overlayLayer = new Container();

    private textureCache = new Map<string, Texture>();
    private visuals = new Map<string, EntityVisual>();
    private ghosts = new Map<string, Ghost>();
    private mineSprites = new Map<string, Container>();
    private projectileSprites = new Map<string, Container>();
    private fxGraphics = new Graphics();
    private explosionGlowLayer = new Container();
    private explosionGlows = new Map<string, Sprite>();
    private rangePreview = new Graphics();
    private placementGhost: Container | null = null;
    private rallyGraphics = new Graphics();

    private decalTexture: RenderTexture | null = null;
    private scorchTexture!: Texture;
    private glowTexture!: Texture;
    private seenExplosions = new Set<string>();

    private fogCanvas: HTMLCanvasElement | null = null;
    private fogDirty = true;
    private vision: VisionGrid | null = null;

    private lastTickAt = 0;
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

        this.buildTerrain(state);
        this.buildMines(state);

        this.world.addChild(this.terrainLayer);
        this.world.addChild(this.decalLayer);
        this.world.addChild(this.mineLayer);
        this.world.addChild(this.rallyGraphics);
        this.world.addChild(this.structureLayer);
        this.world.addChild(this.unitLayer);
        this.world.addChild(this.projectileLayer);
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
        return this.app.renderer?.width / this.app.renderer?.resolution || 1;
    }

    get viewHeight(): number {
        return this.app.renderer?.height / this.app.renderer?.resolution || 1;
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

        // Impassable terrain: merged cell rects filled with the blocked texture.
        const blocked = new Graphics();
        const arena = state.arena;
        for (let row = 0; row < arena.rows; row++) {
            let runStart = -1;
            for (let col = 0; col <= arena.cols; col++) {
                const isBlocked = col < arena.cols && normalizeArenaWalkable(arena)[row * arena.cols + col] === 0;
                if (isBlocked && runStart < 0) runStart = col;
                if (!isBlocked && runStart >= 0) {
                    blocked.rect(runStart * CELL, row * CELL, (col - runStart) * CELL, CELL);
                    runStart = -1;
                }
            }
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
        const ctx = this.fogCanvas.getContext('2d')!;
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
        const color = this.colorBySlot.get(owner) ?? 0x94a3b8;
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
        this.syncProjectiles(state);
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
            this.updateUnitBars(visual, unit);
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
            this.updateStructureVisual(visual, s);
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
            lastTick: this.state?.tick ?? 0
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

    private updateUnitBars(visual: EntityVisual, unit: UnitState): void {
        const def = UNIT_TYPES[unit.type];
        const unlocked = this.state?.research[unit.owner]?.unlocked ?? [];
        const maxHp = effectiveUnitMaxHp(unit.type, unlocked);
        const selected = this.selectedIds.has(unit.id);
        const damaged = unit.hp < maxHp;
        visual.hpBar.visible = damaged || selected;
        if (visual.hpBar.visible) {
            drawHpBar(visual.hpBar, unit.hp / maxHp, def.radius);
        }
        visual.selection.visible = selected;
        if (selected) {
            visual.selection.clear();
            visual.selection.circle(0, 0, def.radius + 4).stroke({ width: 1.5, color: 0x86efac, alpha: 0.9 });
        }
    }

    private updateStructureVisual(visual: EntityVisual, s: StructureState): void {
        const def = STRUCTURE_TYPES[s.type];
        const unlocked = this.state?.research[s.owner]?.unlocked ?? [];
        const maxHp = effectiveStructureMaxHp(s.type, unlocked);
        const selected = this.selectedIds.has(s.id);
        const underConstruction = s.buildProgress < 1;

        visual.detail.alpha = underConstruction ? 0.35 + s.buildProgress * 0.5 : 1;

        visual.extras.clear();
        if (underConstruction) {
            const w = def.radius * 1.6;
            visual.extras
                .rect(-w / 2, def.radius + 6, w, 5)
                .fill(0x1f2937)
                .rect(-w / 2, def.radius + 6, w * s.buildProgress, 5)
                .fill(0xfbbf24)
                .rect(-w / 2, def.radius + 6, w, 5)
                .stroke({ width: 1, color: 0x0b1220 });
        } else if (s.production) {
            const w = def.radius * 1.6;
            visual.extras
                .rect(-w / 2, def.radius + 6, w, 4)
                .fill(0x1f2937)
                .rect(-w / 2, def.radius + 6, w * Math.min(1, s.production.progress), 4)
                .fill(0x38bdf8);
        } else if (s.type === 'shieldGenerator' && def.shieldPoolMax > 0) {
            const poolFrac = Math.max(0, Math.min(1, s.shieldPool / def.shieldPoolMax));
            visual.extras
                .circle(0, 0, def.shieldRadius)
                .stroke({ width: 1.5, color: 0x5eead4, alpha: 0.25 + poolFrac * 0.35 });
            const w = def.radius * 1.6;
            visual.extras
                .rect(-w / 2, def.radius + 6, w, 4)
                .fill(0x1f2937)
                .rect(-w / 2, def.radius + 6, w * poolFrac, 4)
                .fill(0x5eead4);
        }

        const damaged = s.hp < maxHp && !underConstruction;
        visual.hpBar.visible = damaged || selected;
        if (visual.hpBar.visible) {
            drawHpBar(visual.hpBar, s.hp / maxHp, def.radius);
        }

        visual.selection.visible = selected;
        if (selected) {
            visual.selection.clear();
            visual.selection.circle(0, 0, def.radius + 6).stroke({ width: 2, color: 0x86efac, alpha: 0.9 });
        }
    }

    private syncProjectiles(state: WarfrontState): void {
        const live = new Set<string>();
        for (const p of state.projectiles) {
            live.add(p.id);
            if (!this.projectileSprites.has(p.id)) {
                const c = new Container();
                const shadow = new Graphics();
                const isFireball = p.style === 'fireball';
                if (isFireball) {
                    shadow.ellipse(0, 0, 8, 4).fill({ color: 0x000000, alpha: 0.4 });
                } else {
                    shadow.ellipse(0, 0, 5, 2.6).fill({ color: 0x000000, alpha: 0.35 });
                }
                shadow.label = 'shadow';
                const shell = new Graphics();
                if (isFireball) {
                    shell.circle(0, 0, 6.5).fill({ color: 0xff6a2a, alpha: 0.85 });
                    shell.circle(0, 0, 3.8).fill(0xffc24b);
                    shell.circle(0, 0, 1.8).fill(0xfff6c8);
                } else {
                    shell.circle(0, 0, 3.4).fill(0x2b2e33).stroke({ width: 1, color: 0xffc24b });
                }
                shell.label = 'shell';
                c.addChild(shadow);
                c.addChild(shell);
                this.projectileLayer.addChild(c);
                this.projectileSprites.set(p.id, c);
            }
        }
        for (const [id, sprite] of this.projectileSprites) {
            if (!live.has(id)) {
                sprite.destroy({ children: true });
                this.projectileSprites.delete(id);
            }
        }
    }

    private syncMines(state: WarfrontState): void {
        for (const mine of state.arena.mines) {
            const sprite = this.mineSprites.get(mine.id);
            if (sprite) sprite.alpha = mine.extractorId ? 0.25 : 1;
        }
    }

    private stampNewExplosionDecals(state: WarfrontState): void {
        if (!this.decalTexture) return;
        for (const explosion of state.explosions) {
            if (this.seenExplosions.has(explosion.id)) continue;
            this.seenExplosions.add(explosion.id);
            const scale =
                (explosion.size === 'large' ? 2.2 : explosion.size === 'medium' ? 1.2 : 0.75) * DECAL_RESOLUTION;
            const stamp = new Sprite(this.scorchTexture);
            stamp.anchor.set(0.5);
            stamp.position.set(explosion.x * DECAL_RESOLUTION, explosion.y * DECAL_RESOLUTION);
            stamp.scale.set(scale);
            stamp.rotation = (hashString(explosion.id) % 628) / 100;
            this.app.renderer.render({ container: stamp, target: this.decalTexture, clear: false });
            stamp.destroy();
        }
        if (this.seenExplosions.size > 4000) this.seenExplosions.clear();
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
            if (unit) this.updateUnitBars(visual, unit);
            else {
                const s = this.state.structures[id];
                if (s) this.updateStructureVisual(visual, s);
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

            // Fog: hide enemy entities outside vision.
            if (fogOn && visual.owner !== this.localSlot) {
                const visible = isPointVisible(this.vision!, visual.curX, visual.curY);
                visual.root.visible = visible;
            } else {
                visual.root.visible = true;
            }

            if (visual.kind === 'unit' && EXPERIMENTAL_UNIT_TYPES.has(visual.type)) {
                this.updateExperimentalBodyFx(id, visual, nowSec, iconMode);
            }
        }

        this.renderGhosts(fogOn);
        this.renderProjectiles(state, t, iconMode);
        this.renderFx(state, t, iconMode, fogOn);
        this.updateFog();
    }

    /** Idle / motion glow overlays for late-game assault units (detail LOD only). */
    private updateExperimentalBodyFx(id: string, visual: EntityVisual, nowSec: number, iconMode: boolean): void {
        const glow = visual.bodyGlow;
        if (iconMode || !visual.root.visible || !visual.detail.visible) {
            visual.extras.clear();
            if (glow) glow.visible = false;
            return;
        }

        const heading = visual.detail.rotation;
        const moving = Math.hypot(visual.curX - visual.prevX, visual.curY - visual.prevY) > 0.12;
        const phase = ((hashString(id) % 1000) / 1000) * Math.PI * 2;
        const rate = moving ? 7 : 3.2;
        const pulse = 0.5 + 0.5 * Math.sin(nowSec * rate + phase);
        const intensity = moving ? 0.5 + 0.5 * pulse : 0.28 + 0.4 * pulse;

        visual.extras.clear();
        visual.extras.rotation = heading;

        const placeRotated = (lx: number, ly: number): { x: number; y: number } => {
            const c = Math.cos(heading);
            const s = Math.sin(heading);
            return { x: c * lx - s * ly, y: s * lx + c * ly };
        };

        switch (visual.type) {
            case 'plasmaEngine': {
                const core = placeRotated(-2, 0);
                if (glow) {
                    glow.visible = true;
                    glow.position.set(core.x, core.y);
                    glow.tint = 0x67e8f9;
                    glow.alpha = 0.35 + intensity * 0.55;
                    glow.scale.set((10 + intensity * 6) / 32);
                }
                // Core hot spot + rail energy shimmer
                visual.extras.circle(-2, 0, 2.2 + pulse * 1.2).fill({ color: 0xffffff, alpha: 0.25 + intensity * 0.45 });
                visual.extras.circle(-2, 0, 4.5 + pulse).fill({ color: 0xa5f3fc, alpha: 0.12 + intensity * 0.2 });
                const railPulse = 0.35 + intensity * 0.55;
                visual.extras.rect(4, -1, 16, 2).fill({ color: 0x67e8f9, alpha: railPulse * 0.7 });
                visual.extras.rect(20, -2.4, 2.2, 4.8).fill({ color: 0xe0f2fe, alpha: railPulse });
                // Vein flicker
                visual.extras.rect(-12, -5, 20, 1.2).fill({ color: 0x5eead4, alpha: 0.25 + pulse * 0.45 });
                visual.extras.rect(-12, 3.8, 20, 1.2).fill({ color: 0x5eead4, alpha: 0.25 + (1 - pulse) * 0.45 });
                break;
            }
            case 'infernalHowitzer': {
                const muzzle = placeRotated(10, 0);
                if (glow) {
                    glow.visible = true;
                    glow.position.set(muzzle.x, muzzle.y);
                    glow.tint = pulse > 0.55 ? 0xfff1a8 : 0xff6a2a;
                    glow.alpha = 0.3 + intensity * 0.6;
                    glow.scale.set((12 + intensity * 8) / 32);
                }
                visual.extras.circle(10, 0, 3 + pulse * 1.6).fill({ color: 0xfff1a8, alpha: 0.35 + intensity * 0.4 });
                visual.extras.circle(10, 0, 5.5 + pulse).fill({ color: 0xff6a2a, alpha: 0.15 + intensity * 0.25 });
                // Exhaust stack plumes — taller when moving
                const plume = moving ? 3.5 + pulse * 2.5 : 1.5 + pulse * 1.2;
                visual.extras.circle(-8, -14.5 - plume * 0.35, 1.4 + pulse * 0.6).fill({
                    color: 0xff8c3b,
                    alpha: 0.35 + intensity * 0.4
                });
                visual.extras.circle(-2, -15.5 - plume * 0.4, 1.6 + pulse * 0.7).fill({
                    color: 0xff6a2a,
                    alpha: 0.3 + intensity * 0.45
                });
                // Ember vent flicker (staggered)
                for (let i = 0; i < 4; i++) {
                    const flicker = 0.5 + 0.5 * Math.sin(nowSec * (moving ? 9 : 4) + phase + i * 1.1);
                    visual.extras
                        .rect(-12 + i * 5, 4, 2.4, 2)
                        .fill({ color: 0xff6a2a, alpha: 0.2 + flicker * 0.65 * intensity });
                }
                break;
            }
            case 'stormColossus': {
                const core = placeRotated(0, -2);
                if (glow) {
                    glow.visible = true;
                    glow.position.set(core.x, core.y);
                    glow.tint = 0xa78bfa;
                    glow.alpha = 0.28 + intensity * 0.5;
                    glow.scale.set((11 + intensity * 7) / 32);
                }
                visual.extras.circle(0, -2, 2 + pulse).fill({ color: 0xffffff, alpha: 0.3 + intensity * 0.4 });
                visual.extras.circle(-4.4, -17, 2.2 + pulse * 0.8).fill({
                    color: 0xe9d5ff,
                    alpha: 0.35 + intensity * 0.45
                });
                visual.extras.circle(3.6, -17, 2.2 + (1 - pulse) * 0.8).fill({
                    color: 0xe9d5ff,
                    alpha: 0.35 + intensity * 0.45
                });
                // Occasional crackle arc between coil tips
                const crackleOn = ((hashString(id) + Math.floor(nowSec * (moving ? 12 : 5))) & 3) !== 0;
                if (crackleOn) {
                    const wobble = (((hashString(id + String(Math.floor(nowSec * 8))) >> 3) & 7) - 3.5) * 0.6;
                    visual.extras
                        .moveTo(-4.4, -17)
                        .lineTo(wobble, -19.5 + pulse)
                        .lineTo(3.6, -17)
                        .stroke({ width: 1.2, color: 0xc4b5fd, alpha: 0.45 + intensity * 0.4 });
                    visual.extras
                        .moveTo(-4.4, -17)
                        .lineTo(wobble * 0.4, -18.5)
                        .lineTo(3.6, -17)
                        .stroke({ width: 0.6, color: 0xffffff, alpha: 0.55 + intensity * 0.35 });
                }
                // Crown tip spark
                visual.extras.circle(0, -21, 1.2 + pulse * 0.8).fill({
                    color: 0xe9d5ff,
                    alpha: 0.4 + intensity * 0.5
                });
                break;
            }
        }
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
        if (!this.fogSprite || s.owner === this.localSlot || this.localSlot === null) return;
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

    private renderProjectiles(state: WarfrontState, t: number, iconMode: boolean): void {
        for (const p of state.projectiles) {
            const sprite = this.projectileSprites.get(p.id);
            if (!sprite) continue;
            const progress = Math.min(1, (p.ticksElapsed + t) / p.ticksTotal);
            const x = p.startX + (p.targetX - p.startX) * progress;
            const y = p.startY + (p.targetY - p.startY) * progress;
            const flightDist = Math.hypot(p.targetX - p.startX, p.targetY - p.startY);
            const arcHeight = Math.sin(progress * Math.PI) * Math.min(140, flightDist * 0.22);
            sprite.position.set(x, y);
            const shadow = sprite.getChildByLabel('shadow');
            const shell = sprite.getChildByLabel('shell');
            const fireballScale = p.style === 'fireball' ? 1.35 : 1;
            if (shell) {
                shell.position.set(0, -arcHeight);
                shell.scale.set((iconMode ? 2.2 : 1) * fireballScale);
                shell.alpha = p.style === 'fireball' ? 0.75 + 0.25 * Math.sin(progress * Math.PI * 4) : 1;
            }
            if (shadow) shadow.alpha = 0.35 * (1 - arcHeight / 180);
        }
    }

    private renderBuildBeams(
        state: WarfrontState,
        g: Graphics,
        t: number,
        iconMode: boolean,
        fogOn: boolean
    ): void {
        const nowSec = performance.now() * 0.001;
        for (const id of Object.keys(state.units)) {
            const unit = state.units[id]!;
            const order = unit.orders[0];
            if (!order || (order.kind !== 'build' && order.kind !== 'assist') || !order.targetId) continue;
            // On-site builders have cleared their path (same gate as build power / hum).
            if (unit.path !== null) continue;
            const target = state.structures[order.targetId];
            if (!target) continue;

            const from = this.interpolatedEntityPos(unit.id, unit.x, unit.y, t);
            const to = this.interpolatedEntityPos(target.id, target.x, target.y, t);

            if (fogOn && this.vision) {
                const localOwns =
                    this.localSlot !== null && (unit.owner === this.localSlot || target.owner === this.localSlot);
                if (
                    !localOwns &&
                    !isPointVisible(this.vision, from.x, from.y) &&
                    !isPointVisible(this.vision, to.x, to.y)
                ) {
                    continue;
                }
            }

            const phase = ((hashString(id) % 1000) / 1000) * Math.PI * 2;
            const pulse = 0.55 + 0.45 * Math.sin(nowSec * 7 + phase);
            const width = iconMode ? 3.2 : 1.8;
            // Soft amber outer cable + bright core — reads as a power feed next to the build hum.
            g.moveTo(from.x, from.y)
                .lineTo(to.x, to.y)
                .stroke({ width: width + 1.4, color: 0xf59e0b, alpha: 0.22 + pulse * 0.2 });
            g.moveTo(from.x, from.y)
                .lineTo(to.x, to.y)
                .stroke({ width, color: 0xfde68a, alpha: 0.45 + pulse * 0.4 });
            g.circle(from.x, from.y, iconMode ? 4 : 2.5).fill({
                color: 0xfbbf24,
                alpha: 0.5 + pulse * 0.35
            });
            g.circle(to.x, to.y, iconMode ? 5 : 3).fill({
                color: 0xfde68a,
                alpha: 0.4 + pulse * 0.35
            });
        }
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

        this.renderBuildBeams(state, g, t, iconMode, fogOn);

        for (const tracer of state.tracers) {
            if (fogOn && this.vision) {
                if (!isPointVisible(this.vision, tracer.fromX, tracer.fromY) && !isPointVisible(this.vision, tracer.toX, tracer.toY)) {
                    continue;
                }
            }
            const style = tracer.style ?? 'kinetic';
            const fade = 0.45 * Math.min(2, tracer.ticksRemaining);

            if (style === 'laser') {
                const muzzleR = iconMode ? 6 : 4;
                g.circle(tracer.fromX, tracer.fromY, muzzleR).fill({ color: 0x67e8f9, alpha: fade });
                g.circle(tracer.fromX, tracer.fromY, muzzleR * 0.4).fill({ color: 0xffffff, alpha: Math.min(1, fade * 1.6) });
                g.moveTo(tracer.fromX, tracer.fromY)
                    .lineTo(tracer.toX, tracer.toY)
                    .stroke({ width: iconMode ? 5 : 3.2, color: 0x22d3ee, alpha: fade * 0.45 });
                g.moveTo(tracer.fromX, tracer.fromY)
                    .lineTo(tracer.toX, tracer.toY)
                    .stroke({ width: iconMode ? 2 : 1.2, color: 0xffffff, alpha: Math.min(1, fade * 1.4) });
                const hitR = iconMode ? 12 : 8;
                g.circle(tracer.toX, tracer.toY, hitR).fill({ color: 0xa5f3fc, alpha: 0.5 * fade });
                g.circle(tracer.toX, tracer.toY, hitR * 0.35).fill({ color: 0xffffff, alpha: 0.9 * fade });
                continue;
            }

            if (style === 'lightning') {
                const seed = hashString(tracer.id);
                const dx = tracer.toX - tracer.fromX;
                const dy = tracer.toY - tracer.fromY;
                const len = Math.hypot(dx, dy) || 1;
                const nx = -dy / len;
                const ny = dx / len;
                const segments = 6;
                const points: Array<{ x: number; y: number }> = [{ x: tracer.fromX, y: tracer.fromY }];
                for (let i = 1; i < segments; i++) {
                    const tSeg = i / segments;
                    const wobble = (((seed >> (i * 3)) & 7) - 3.5) * (iconMode ? 8 : 5);
                    points.push({
                        x: tracer.fromX + dx * tSeg + nx * wobble,
                        y: tracer.fromY + dy * tSeg + ny * wobble
                    });
                }
                points.push({ x: tracer.toX, y: tracer.toY });
                for (let i = 0; i < points.length - 1; i++) {
                    const a = points[i]!;
                    const b = points[i + 1]!;
                    g.moveTo(a.x, a.y)
                        .lineTo(b.x, b.y)
                        .stroke({ width: iconMode ? 4 : 2.4, color: 0xa78bfa, alpha: fade * 0.7 });
                    g.moveTo(a.x, a.y)
                        .lineTo(b.x, b.y)
                        .stroke({ width: iconMode ? 1.8 : 1.1, color: 0xffffff, alpha: Math.min(1, fade * 1.5) });
                }
                // Deterministic fork
                const mid = points[Math.floor(points.length / 2)]!;
                const forkLen = iconMode ? 22 : 14;
                const forkAngle = ((seed % 60) - 30) * (Math.PI / 180);
                const baseAngle = Math.atan2(dy, dx);
                g.moveTo(mid.x, mid.y)
                    .lineTo(
                        mid.x + Math.cos(baseAngle + forkAngle) * forkLen,
                        mid.y + Math.sin(baseAngle + forkAngle) * forkLen
                    )
                    .stroke({ width: iconMode ? 2.2 : 1.3, color: 0xc4b5fd, alpha: fade });
                g.circle(tracer.fromX, tracer.fromY, iconMode ? 6 : 4).fill({ color: 0xe9d5ff, alpha: fade });
                g.circle(tracer.toX, tracer.toY, iconMode ? 10 : 7).fill({ color: 0xa78bfa, alpha: 0.55 * fade });
                g.circle(tracer.toX, tracer.toY, iconMode ? 4 : 2.5).fill({ color: 0xffffff, alpha: 0.9 * fade });
                continue;
            }

            // Kinetic (default) — orange muzzle, yellow line, starburst hit
            const muzzleR = iconMode ? 5 : 3;
            g.circle(tracer.fromX, tracer.fromY, muzzleR).fill({ color: 0xff8c3b, alpha: fade });
            g.circle(tracer.fromX, tracer.fromY, muzzleR * 0.45).fill({ color: 0xfff6c8, alpha: Math.min(1, fade * 1.8) });

            g.moveTo(tracer.fromX, tracer.fromY)
                .lineTo(tracer.toX, tracer.toY)
                .stroke({ width: iconMode ? 3 : 1.5, color: 0xffe08a, alpha: fade });

            const hitFade = Math.min(1, 0.55 * tracer.ticksRemaining);
            const hitR = iconMode ? 14 : 9;
            const spikeCount = 6;
            for (let i = 0; i < spikeCount; i++) {
                const a = (i / spikeCount) * Math.PI * 2 + 0.2;
                const inner = hitR * 0.25;
                const outer = hitR * (i % 2 === 0 ? 1 : 0.65);
                const ax = tracer.toX + Math.cos(a) * inner;
                const ay = tracer.toY + Math.sin(a) * inner;
                const bx = tracer.toX + Math.cos(a) * outer;
                const by = tracer.toY + Math.sin(a) * outer;
                g.moveTo(ax, ay)
                    .lineTo(bx, by)
                    .stroke({ width: iconMode ? 2.4 : 1.6, color: 0xffb347, alpha: hitFade });
            }
            g.circle(tracer.toX, tracer.toY, hitR * 0.35).fill({ color: 0xff6a2a, alpha: 0.55 * tracer.ticksRemaining });
            g.circle(tracer.toX, tracer.toY, hitR * 0.18).fill({ color: 0xfff1a8, alpha: 0.85 * tracer.ticksRemaining });
        }

        const liveGlows = new Set<string>();
        for (const explosion of state.explosions) {
            // Always draw explosions — after an HQ kill, vision can shrink and would
            // otherwise hide the blast that just decided the match.
            const maxRadius = explosion.size === 'large' ? 64 : explosion.size === 'medium' ? 34 : 22;
            const total = explosion.size === 'large' ? 18 : explosion.size === 'medium' ? 6 : 6;
            const life = 1 - explosion.ticksRemaining / total;
            const radius = maxRadius * (0.35 + life * 0.65);
            const fade = Math.max(0, 1 - life);

            liveGlows.add(explosion.id);
            let glow = this.explosionGlows.get(explosion.id);
            if (!glow) {
                glow = new Sprite(this.glowTexture);
                glow.anchor.set(0.5);
                this.explosionGlowLayer.addChild(glow);
                this.explosionGlows.set(explosion.id, glow);
            }
            glow.position.set(explosion.x, explosion.y);
            // Texture is 64px; scale so soft edge matches the blast radius.
            glow.scale.set((radius * 2.4) / 32);
            glow.tint = life < 0.2 ? 0xffffff : life < 0.55 ? 0xffc14d : 0xff6a2a;
            glow.alpha = fade * (life < 0.25 ? 0.95 : 0.55);

            g.circle(explosion.x, explosion.y, radius).fill({ color: 0xff8c3b, alpha: 0.45 * fade });
            g.circle(explosion.x, explosion.y, radius * 0.5).fill({ color: 0xffe08a, alpha: 0.75 * fade });
            g.circle(explosion.x, explosion.y, radius * (0.7 + life * 0.5)).stroke({
                width: 2.2 * fade,
                color: 0xffb347,
                alpha: 0.55 * fade
            });
        }

        for (const [id, glow] of this.explosionGlows) {
            if (liveGlows.has(id)) continue;
            glow.destroy();
            this.explosionGlows.delete(id);
        }
    }

    destroy(): void {
        this.destroyed = true;
        for (const glow of this.explosionGlows.values()) glow.destroy();
        this.explosionGlows.clear();
        if (this.app.renderer) {
            this.app.destroy(true, { children: true, texture: true });
        }
    }
}

function drawHpBar(g: Graphics, ratio: number, radius: number): void {
    const w = Math.max(16, radius * 1.8);
    const clamped = Math.max(0, Math.min(1, ratio));
    const color = clamped > 0.55 ? 0x4ade80 : clamped > 0.25 ? 0xfbbf24 : 0xef4444;
    g.clear();
    g.rect(-w / 2, -radius - 9, w, 3.4).fill({ color: 0x111827, alpha: 0.85 });
    g.rect(-w / 2, -radius - 9, w * clamped, 3.4).fill(color);
}

function lerpAngle(a: number, b: number, t: number): number {
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
}

function hashString(s: string): number {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}
