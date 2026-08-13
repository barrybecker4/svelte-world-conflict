import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { hashString } from '$lib/renderer/renderHelpers';

/** Mass / extraction accent — matches mine / crystal family. */
export const MASS_UPGRADE_GLOW = 0x35d0a0;
export const MASS_UPGRADE_HOT = 0x8ffce0;
/** Hot energy accents for Efficient Power (cyan towers + warm core boost). */
export const ENERGY_UPGRADE_CORE = 0xfff1a8;
export const ENERGY_UPGRADE_HOT = 0xffffff;
export const ENERGY_UPGRADE_TOWER = 0x67e8f9;

export interface EconomyUpgradeFxBundle {
    root: Container;
    /** Static upgraded hardware drawn once (pipes / cage / conduits). */
    structure: Graphics;
    /** Animated ring / arcs redrawn each pulse. */
    ring: Graphics;
    /** Additive hotspot sprites on crystals, core, towers. */
    cores: Sprite[];
    /** Strategic-zoom cue parented under the icon container. */
    iconMark: Graphics;
}

export interface EconomyUpgradeFxVisual {
    type: string;
    detail: Container;
    icon: Container;
    root: { visible: boolean };
    structureGlow: Sprite | null;
    economyUpgradeFx: EconomyUpgradeFxBundle | null;
    economyUpgraded: boolean;
    radius: number;
}

function glowSprite(texture: Texture, tint: number, scale: number, x: number, y: number, alpha = 0.45): Sprite {
    const s = new Sprite(texture);
    s.anchor.set(0.5);
    s.blendMode = 'add';
    s.tint = tint;
    s.scale.set(scale);
    s.alpha = alpha;
    s.position.set(x, y);
    return s;
}

/** Build upgraded hardware + glowing-part overlays for Improved Extraction / Efficient Power. */
export function createEconomyUpgradeFx(
    type: string,
    radius: number,
    glowTexture: Texture
): EconomyUpgradeFxBundle | null {
    if (type !== 'extractor' && type !== 'powerPlant') return null;

    const root = new Container();
    const structure = new Graphics();
    const ring = new Graphics();
    root.addChild(structure);
    root.addChild(ring);

    const cores: Sprite[] = [];
    const r = radius;

    if (type === 'extractor') {
        drawExtractorUpgradeStructure(structure, r);

        // Drill well + crystal feeder tips.
        const spots: Array<{ x: number; y: number; scale: number; tint: number; alpha?: number }> = [
            { x: 0, y: -r * 0.02, scale: (r * 0.7) / 64, tint: MASS_UPGRADE_HOT, alpha: 0.5 },
            { x: 0, y: -r * 0.02, scale: (r * 0.38) / 64, tint: MASS_UPGRADE_GLOW, alpha: 0.55 }
        ];
        for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i + Math.PI / 6;
            spots.push({
                x: Math.cos(angle) * r * 0.78,
                y: Math.sin(angle) * r * 0.55,
                scale: (r * 0.4) / 64,
                tint: i % 2 === 0 ? MASS_UPGRADE_GLOW : MASS_UPGRADE_HOT,
                alpha: 0.48
            });
        }
        for (const spot of spots) {
            const core = glowSprite(glowTexture, spot.tint, spot.scale, spot.x, spot.y, spot.alpha ?? 0.45);
            root.addChild(core);
            cores.push(core);
        }
    } else {
        drawPowerPlantUpgradeStructure(structure, r);

        // Hotter reactor + cooling-tower crowns.
        const spots: Array<{ x: number; y: number; scale: number; tint: number; alpha?: number }> = [
            { x: 0, y: -r * 0.02, scale: (r * 0.95) / 64, tint: ENERGY_UPGRADE_CORE, alpha: 0.42 },
            { x: 0, y: -r * 0.02, scale: (r * 0.45) / 64, tint: ENERGY_UPGRADE_HOT, alpha: 0.4 },
            { x: -r * 0.38, y: -r * 0.72, scale: (r * 0.48) / 64, tint: ENERGY_UPGRADE_TOWER, alpha: 0.55 },
            { x: r * 0.38, y: -r * 0.72, scale: (r * 0.48) / 64, tint: ENERGY_UPGRADE_TOWER, alpha: 0.55 },
            { x: -r * 0.62, y: r * 0.12, scale: (r * 0.32) / 64, tint: ENERGY_UPGRADE_TOWER, alpha: 0.4 },
            { x: r * 0.62, y: r * 0.12, scale: (r * 0.32) / 64, tint: ENERGY_UPGRADE_TOWER, alpha: 0.4 }
        ];
        for (const spot of spots) {
            const core = glowSprite(glowTexture, spot.tint, spot.scale, spot.x, spot.y, spot.alpha ?? 0.4);
            root.addChild(core);
            cores.push(core);
        }
    }

    const iconMark = new Graphics();
    iconMark.visible = false;

    return { root, structure, ring, cores, iconMark };
}

/** Crystal feeder pipes + collector nodes bolted onto the extractor footprint. */
function drawExtractorUpgradeStructure(g: Graphics, r: number): void {
    g.clear();
    // Collector ring around the drill well.
    g.circle(0, -r * 0.02, r * 0.32).stroke({
        width: 1.6,
        color: MASS_UPGRADE_GLOW,
        alpha: 0.7
    });
    g.circle(0, -r * 0.02, r * 0.18).fill({
        color: MASS_UPGRADE_GLOW,
        alpha: 0.22
    });

    for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i + Math.PI / 6;
        const ix = Math.cos(angle) * r * 0.28;
        const iy = Math.sin(angle) * r * 0.2 - r * 0.02;
        const ox = Math.cos(angle) * r * 0.78;
        const oy = Math.sin(angle) * r * 0.55;
        g.moveTo(ix, iy).lineTo(ox, oy).stroke({
            width: 1.8,
            color: MASS_UPGRADE_GLOW,
            alpha: 0.75
        });
        g.circle(ox, oy, 2.1).fill({ color: MASS_UPGRADE_HOT, alpha: 0.85 });
        g.circle(ox, oy, 3.2).stroke({ width: 1, color: MASS_UPGRADE_GLOW, alpha: 0.55 });
    }
}

/** Reactor cage braces + energy conduits out to cooling towers / side banks. */
function drawPowerPlantUpgradeStructure(g: Graphics, r: number): void {
    g.clear();
    // Reinforced cage around the orange core.
    const cageR = r * 0.42;
    const segments = 8;
    for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2 - Math.PI / 2;
        const span = (Math.PI * 2) / segments / 1.45;
        g.moveTo(Math.cos(a0) * cageR, Math.sin(a0) * cageR - r * 0.02)
            .arc(0, -r * 0.02, cageR, a0, a0 + span)
            .stroke({ width: 2, color: ENERGY_UPGRADE_CORE, alpha: 0.65 });
    }
    g.circle(0, -r * 0.02, r * 0.2).stroke({
        width: 1.4,
        color: ENERGY_UPGRADE_HOT,
        alpha: 0.5
    });

    // Conduits from core toward cooling towers.
    const towers: Array<{ x: number; y: number }> = [
        { x: -r * 0.38, y: -r * 0.72 },
        { x: r * 0.38, y: -r * 0.72 }
    ];
    for (const t of towers) {
        g.moveTo(0, -r * 0.18).lineTo(t.x * 0.45, -r * 0.4).lineTo(t.x, t.y).stroke({
            width: 1.7,
            color: ENERGY_UPGRADE_TOWER,
            alpha: 0.7
        });
        g.circle(t.x, t.y, 2.4).fill({ color: ENERGY_UPGRADE_TOWER, alpha: 0.8 });
    }

    // Side bank charge nodes.
    for (const sx of [-r * 0.62, r * 0.62]) {
        g.roundRect(sx - 2.5, r * 0.02, 5, 8, 1).fill({ color: ENERGY_UPGRADE_TOWER, alpha: 0.35 });
        g.circle(sx, r * 0.12, 1.8).fill({ color: ENERGY_UPGRADE_TOWER, alpha: 0.75 });
    }
}

/** Idle under-glow tint/scale for research / shield structures. */
export function economyStructureGlowStyle(
    type: string,
    upgraded: boolean
): { tint: number; scaleMul: number; alphaMul: number } {
    if (type === 'extractor') {
        return upgraded
            ? { tint: MASS_UPGRADE_GLOW, scaleMul: 1.4, alphaMul: 0.35 }
            : { tint: 0x5eead4, scaleMul: 2.25, alphaMul: 0.42 };
    }
    if (type === 'powerPlant') {
        return upgraded
            ? { tint: ENERGY_UPGRADE_CORE, scaleMul: 1.4, alphaMul: 0.35 }
            : { tint: 0x67e8f9, scaleMul: 2.25, alphaMul: 0.42 };
    }
    return { tint: 0x67e8f9, scaleMul: 2.25, alphaMul: 0.5 };
}

/** Attach or tear down upgrade FX when research unlock state flips. */
export function syncEconomyUpgradeFx(
    visual: EconomyUpgradeFxVisual,
    upgraded: boolean,
    glowTexture: Texture
): void {
    visual.economyUpgraded = upgraded;

    if (visual.structureGlow) {
        const style = economyStructureGlowStyle(visual.type, upgraded);
        visual.structureGlow.tint = style.tint;
        visual.structureGlow.scale.set((visual.radius * style.scaleMul) / 64);
    }

    if (!upgraded) {
        if (visual.economyUpgradeFx) {
            visual.economyUpgradeFx.root.destroy({ children: true });
            visual.economyUpgradeFx.iconMark.destroy();
            visual.economyUpgradeFx = null;
        }
        return;
    }

    if (visual.economyUpgradeFx) return;

    const fx = createEconomyUpgradeFx(visual.type, visual.radius, glowTexture);
    if (!fx) return;
    // Above hull so upgraded hardware and glows read on the sprite.
    visual.detail.addChild(fx.root);
    visual.icon.addChild(fx.iconMark);
    visual.economyUpgradeFx = fx;
}

/** Pulse glowing parts + strategic icon ring while upgraded. */
export function updateEconomyUpgradeFx(
    id: string,
    visual: EconomyUpgradeFxVisual,
    nowSec: number,
    iconMode: boolean
): void {
    const fx = visual.economyUpgradeFx;
    if (!fx) return;

    if (!visual.root.visible) {
        fx.root.visible = false;
        fx.iconMark.visible = false;
        return;
    }

    const phase = ((hashString(id) % 1000) / 1000) * Math.PI * 2;
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 2.4 + phase);
    const beat = 0.55 + 0.45 * pulse;

    if (iconMode) {
        fx.root.visible = false;
        fx.iconMark.visible = true;
        drawIconUpgradeMark(fx.iconMark, visual.type, visual.radius, beat);
        return;
    }

    fx.iconMark.visible = false;
    fx.iconMark.clear();
    fx.root.visible = true;

    for (let i = 0; i < fx.cores.length; i++) {
        const core = fx.cores[i]!;
        const lag = i * 0.35;
        const local = 0.5 + 0.5 * Math.sin(nowSec * 2.4 + phase + lag);
        // Strong enough to read at a glance; still localized to parts.
        core.alpha = 0.32 + 0.38 * local;
    }

    drawUpgradeRing(fx.ring, visual.type, visual.radius, nowSec, phase, beat);
}

function drawUpgradeRing(
    g: Graphics,
    type: string,
    radius: number,
    nowSec: number,
    phase: number,
    beat: number
): void {
    g.clear();
    const r = radius;

    if (type === 'extractor') {
        g.regularPoly(0, -r * 0.02, r * 0.88, 6, nowSec * 0.15 + phase * 0.05).stroke({
            width: 1.4,
            color: MASS_UPGRADE_GLOW,
            alpha: 0.28 + 0.32 * beat
        });
        g.regularPoly(0, -r * 0.02, r * 0.55, 6, -nowSec * 0.2 + phase).stroke({
            width: 1.1,
            color: MASS_UPGRADE_HOT,
            alpha: 0.18 + 0.22 * beat
        });
        return;
    }

    // Sweeping charge arcs around the reactor cage.
    const segments = 6;
    for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2 + nowSec * 0.9 + phase;
        const span = (Math.PI * 2) / segments / 1.8;
        g.moveTo(Math.cos(a0) * r * 0.5, Math.sin(a0) * r * 0.5 - r * 0.02)
            .arc(0, -r * 0.02, r * 0.5, a0, a0 + span)
            .stroke({ width: 1.5, color: ENERGY_UPGRADE_CORE, alpha: 0.22 + 0.28 * beat });
    }
}

function drawIconUpgradeMark(g: Graphics, type: string, radius: number, beat: number): void {
    g.clear();
    const size = Math.max(7, radius * 0.45);
    if (type === 'extractor') {
        g.circle(0, 0, size * 0.75).stroke({
            width: 1.2,
            color: MASS_UPGRADE_GLOW,
            alpha: 0.4 + 0.3 * beat
        });
        g.circle(0, 0, size * 0.28).fill({
            color: MASS_UPGRADE_GLOW,
            alpha: 0.4 + 0.3 * beat
        });
        return;
    }
    g.circle(0, 0, size * 0.8).stroke({
        width: 1.2,
        color: ENERGY_UPGRADE_CORE,
        alpha: 0.4 + 0.3 * beat
    });
    g.circle(0, 0, size * 0.26).fill({
        color: ENERGY_UPGRADE_CORE,
        alpha: 0.4 + 0.3 * beat
    });
}
