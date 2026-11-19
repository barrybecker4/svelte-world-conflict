import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { STRUCTURE_TYPES, type StructureTypeId } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES, type UnitTypeId } from '#lib/game/constants/unitTypes.js';
import { STRUCTURE_GLOW_TYPES } from '#lib/renderer/assets/assetManifest.js';
import {
    createEconomyIdleFx,
    type EconomyIdleFxBundle
} from '#lib/renderer/fx/economyIdleFx.js';
import {
    createEconomyUpgradeFx,
    economyStructureGlowStyle,
    type EconomyUpgradeFxBundle
} from '#lib/renderer/fx/economyUpgradeFx.js';
import {
    createExperimentalFx,
    type ExperimentalFxBundle
} from '#lib/renderer/fx/experimentalBodyFx.js';
import { isExperimentalUnitType } from '#lib/renderer/core/experimentalUnits.js';
import {
    spriteWorldScale,
    structureTextures,
    unitTextures
} from '#lib/renderer/assets/spriteAssets.js';

export interface EntityVisual {
    root: Container;
    detail: Container;
    underlay: Graphics;
    base: Sprite;
    accent: Sprite;
    damage: Sprite;
    damageMid: Texture;
    damageHeavy: Texture;
    icon: Container;
    iconBase: Sprite;
    iconAccent: Sprite;
    hpBar: Graphics;
    selection: Graphics;
    extras: Graphics;
    bodyGlow: Sprite | null;
    experimentalFx: ExperimentalFxBundle | null;
    structureGlow: Sprite | null;
    economyIdleFx: EconomyIdleFxBundle | null;
    economyUpgradeFx: EconomyUpgradeFxBundle | null;
    kind: 'unit' | 'structure';
    type: string;
    owner: number;
    economyUpgraded: boolean;
    radius: number;
    detailScale: number;
    iconBaseScale: number;
    prevX: number;
    prevY: number;
    prevHeading: number;
    curX: number;
    curY: number;
    curHeading: number;
    /** null until first sync observes fireCooldown (avoids false attack pulse). */
    prevFireCooldown: number | null;
    attackPulseUntilSec: number;
}

export interface BodySprites {
    detail: Container;
    base: Sprite;
    accent: Sprite;
    damage: Sprite;
    damageMid: Texture;
    damageHeavy: Texture;
    icon: Container;
    iconBase: Sprite;
    iconAccent: Sprite;
    detailScale: number;
    iconBaseScale: number;
    radius: number;
}

export function entityRadius(kind: 'unit' | 'structure', type: string): number {
    if (kind === 'unit') {
        const def = UNIT_TYPES[type as UnitTypeId];
        if (!def) throw new Error(`entityRadius: unknown unit type ${type}`);
        return def.radius;
    }
    const def = STRUCTURE_TYPES[type as StructureTypeId];
    if (!def) throw new Error(`entityRadius: unknown structure type ${type}`);
    return def.radius;
}

export function buildBodySprites(
    kind: 'unit' | 'structure',
    type: string,
    teamColor: number
): BodySprites {
    const radius = entityRadius(kind, type);
    const pack =
        kind === 'unit'
            ? unitTextures(type as UnitTypeId)
            : structureTextures(type as StructureTypeId);

    const detailScale = spriteWorldScale(radius, pack.base.width);
    const iconBaseScale = spriteWorldScale(radius, pack.icon.width, 2.2);
    const iconAccentScale = spriteWorldScale(radius, pack.accent.width, 2.2);

    const detail = new Container();
    const base = new Sprite(pack.base);
    base.anchor.set(0.5);
    base.scale.set(detailScale);
    const accent = new Sprite(pack.accent);
    accent.anchor.set(0.5);
    accent.scale.set(detailScale);
    accent.tint = teamColor;
    const damage = new Sprite(pack.damageMid);
    damage.anchor.set(0.5);
    damage.scale.set(detailScale);
    damage.visible = false;
    detail.addChild(base);
    detail.addChild(accent);
    detail.addChild(damage);

    const icon = new Container();
    const iconBase = new Sprite(pack.icon);
    iconBase.anchor.set(0.5);
    iconBase.scale.set(iconBaseScale);
    const iconAccent = new Sprite(pack.accent);
    iconAccent.anchor.set(0.5);
    iconAccent.scale.set(iconAccentScale);
    iconAccent.tint = teamColor;
    iconAccent.alpha = 0.85;
    icon.addChild(iconBase);
    icon.addChild(iconAccent);
    icon.visible = false;

    return {
        detail,
        base,
        accent,
        damage,
        damageMid: pack.damageMid,
        damageHeavy: pack.damageHeavy,
        icon,
        iconBase,
        iconAccent,
        detailScale,
        iconBaseScale,
        radius
    };
}

function createUnderlay(kind: 'unit' | 'structure', radius: number): Graphics {
    const underlay = new Graphics();
    const ur = radius * (kind === 'structure' ? 0.95 : 0.85);
    underlay.ellipse(2, ur * 0.2, ur * 0.95, ur * 0.32).fill({ color: 0x000000, alpha: 0.22 });
    return underlay;
}

export interface CreateEntityVisualOpts {
    id: string;
    kind: 'unit' | 'structure';
    type: string;
    owner: number;
    x: number;
    y: number;
    heading: number;
    teamColor: number;
    economyUpgraded: boolean;
    glowTexture: Texture;
    structureGlowTex: Texture;
    unitLayer: Container;
    structureLayer: Container;
}

export function createEntityVisual(
    opts: CreateEntityVisualOpts,
    visuals: Map<string, EntityVisual>
): EntityVisual {
    const { kind, type, owner, x, y, heading, teamColor, economyUpgraded } = opts;
    const root = new Container();
    const body = buildBodySprites(kind, type, teamColor);
    const underlay = createUnderlay(kind, body.radius);

    const selection = new Graphics();
    selection.visible = false;
    const hpBar = new Graphics();
    hpBar.visible = false;
    const extras = new Graphics();

    let bodyGlow: Sprite | null = null;
    let experimentalFx: ExperimentalFxBundle | null = null;
    if (kind === 'unit' && isExperimentalUnitType(type)) {
        bodyGlow = new Sprite(opts.glowTexture);
        bodyGlow.anchor.set(0.5);
        bodyGlow.blendMode = 'add';
        bodyGlow.visible = false;
        experimentalFx = createExperimentalFx(type, opts.glowTexture);
        if (experimentalFx) {
            body.detail.addChildAt(experimentalFx.root, 0);
        }
        body.detail.addChild(bodyGlow);
    }

    let structureGlow: Sprite | null = null;
    if (kind === 'structure' && STRUCTURE_GLOW_TYPES.has(type as StructureTypeId)) {
        const glowStyle = economyStructureGlowStyle(type, economyUpgraded);
        structureGlow = new Sprite(opts.structureGlowTex);
        structureGlow.anchor.set(0.5);
        structureGlow.blendMode = 'add';
        structureGlow.tint = glowStyle.tint;
        structureGlow.scale.set((body.radius * glowStyle.scaleMul) / 64);
        structureGlow.alpha = 0.35;
        body.detail.addChildAt(structureGlow, 0);
    }

    let economyIdleFx: EconomyIdleFxBundle | null = null;
    if (kind === 'structure') {
        economyIdleFx = createEconomyIdleFx(type, body.radius, opts.structureGlowTex);
        if (economyIdleFx) {
            body.detail.addChild(economyIdleFx.root);
        }
    }

    let economyUpgradeFx: EconomyUpgradeFxBundle | null = null;
    if (kind === 'structure' && economyUpgraded) {
        economyUpgradeFx = createEconomyUpgradeFx(type, body.radius, opts.structureGlowTex);
        if (economyUpgradeFx) {
            body.detail.addChild(economyUpgradeFx.root);
            body.icon.addChild(economyUpgradeFx.iconMark);
        }
    }

    root.addChild(selection);
    root.addChild(underlay);
    root.addChild(body.detail);
    root.addChild(body.icon);
    root.addChild(extras);
    root.addChild(hpBar);
    root.position.set(x, y);

    const visual: EntityVisual = {
        root,
        detail: body.detail,
        underlay,
        base: body.base,
        accent: body.accent,
        damage: body.damage,
        damageMid: body.damageMid,
        damageHeavy: body.damageHeavy,
        icon: body.icon,
        iconBase: body.iconBase,
        iconAccent: body.iconAccent,
        hpBar,
        selection,
        extras,
        bodyGlow,
        experimentalFx,
        structureGlow,
        economyIdleFx,
        economyUpgradeFx,
        kind,
        type,
        owner,
        economyUpgraded,
        radius: body.radius,
        detailScale: body.detailScale,
        iconBaseScale: body.iconBaseScale,
        prevX: x,
        prevY: y,
        prevHeading: heading,
        curX: x,
        curY: y,
        curHeading: heading,
        prevFireCooldown: null,
        attackPulseUntilSec: 0
    };
    visuals.set(opts.id, visual);
    (kind === 'unit' ? opts.unitLayer : opts.structureLayer).addChild(root);
    return visual;
}

export function advanceEntityPose(
    visual: EntityVisual,
    x: number,
    y: number,
    heading: number,
    tickAdvanced: boolean
): void {
    if (tickAdvanced) {
        visual.prevX = visual.curX;
        visual.prevY = visual.curY;
        visual.prevHeading = visual.curHeading;
        visual.curX = x;
        visual.curY = y;
        visual.curHeading = heading;
        return;
    }
    visual.curX = x;
    visual.curY = y;
}

export function interpolatedPos(
    visual: EntityVisual | undefined,
    x: number,
    y: number,
    t: number
): { x: number; y: number } {
    if (!visual) return { x, y };
    return {
        x: visual.prevX + (visual.curX - visual.prevX) * t,
        y: visual.prevY + (visual.curY - visual.prevY) * t
    };
}
