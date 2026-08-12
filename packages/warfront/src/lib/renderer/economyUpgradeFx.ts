import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { hashString } from '$lib/renderer/renderHelpers';

/** Mass / extraction accent — matches legacy procedural upgraded extractor art. */
export const MASS_UPGRADE_GLOW = 0x35d0a0;
/** Hot energy core for Efficient Power. */
export const ENERGY_UPGRADE_CORE = 0xfff1a8;
export const ENERGY_UPGRADE_HOT = 0xffffff;

export interface EconomyUpgradeFxBundle {
    root: Container;
    /** Footprint ring / reactor arcs redrawn each pulse. */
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

/** Build glowing-part overlays for Improved Extraction / Efficient Power. */
export function createEconomyUpgradeFx(
    type: string,
    radius: number,
    glowTexture: Texture
): EconomyUpgradeFxBundle | null {
    if (type !== 'extractor' && type !== 'powerPlant') return null;

    const root = new Container();
    const ring = new Graphics();
    root.addChild(ring);

    const cores: Sprite[] = [];
    const r = radius;

    if (type === 'extractor') {
        // Compact crystal / drill hotspots — stay on the hull, not a ground bloom.
        const spots: Array<{ x: number; y: number; scale: number; tint: number }> = [
            { x: 0, y: -r * 0.12, scale: (r * 0.95) / 64, tint: MASS_UPGRADE_GLOW },
            { x: 0, y: r * 0.18, scale: (r * 1.15) / 64, tint: 0x5eead4 },
            { x: -r * 0.4, y: r * 0.3, scale: (r * 0.65) / 64, tint: MASS_UPGRADE_GLOW },
            { x: r * 0.42, y: r * 0.26, scale: (r * 0.65) / 64, tint: MASS_UPGRADE_GLOW }
        ];
        for (const spot of spots) {
            const core = glowSprite(glowTexture, spot.tint, spot.scale, spot.x, spot.y, 0.42);
            root.addChild(core);
            cores.push(core);
        }
    } else {
        // Soft reactor dome + tower tips — no oversized white washout.
        const spots: Array<{ x: number; y: number; scale: number; tint: number; alpha?: number }> = [
            { x: 0, y: -r * 0.08, scale: (r * 1.25) / 64, tint: ENERGY_UPGRADE_CORE, alpha: 0.38 },
            { x: 0, y: -r * 0.08, scale: (r * 0.65) / 64, tint: ENERGY_UPGRADE_HOT, alpha: 0.28 },
            { x: -r * 0.55, y: -r * 0.55, scale: (r * 0.65) / 64, tint: 0x67e8f9, alpha: 0.4 },
            { x: r * 0.55, y: -r * 0.55, scale: (r * 0.65) / 64, tint: 0x67e8f9, alpha: 0.4 }
        ];
        for (const spot of spots) {
            const core = glowSprite(glowTexture, spot.tint, spot.scale, spot.x, spot.y, spot.alpha ?? 0.4);
            root.addChild(core);
            cores.push(core);
        }
    }

    const iconMark = new Graphics();
    iconMark.visible = false;

    return { root, ring, cores, iconMark };
}

/** Idle under-glow tint/scale for economy structures (upgraded vs baseline). */
export function economyStructureGlowStyle(
    type: string,
    upgraded: boolean
): { tint: number; scaleMul: number; alphaMul: number } {
    if (type === 'extractor') {
        return upgraded
            ? { tint: MASS_UPGRADE_GLOW, scaleMul: 3.15, alphaMul: 1.12 }
            : { tint: 0x5eead4, scaleMul: 2.8, alphaMul: 1 };
    }
    if (type === 'powerPlant') {
        return upgraded
            ? { tint: ENERGY_UPGRADE_CORE, scaleMul: 3.1, alphaMul: 1.12 }
            : { tint: 0x67e8f9, scaleMul: 2.8, alphaMul: 1 };
    }
    // researchPlant / shieldGenerator baseline
    return { tint: 0x67e8f9, scaleMul: 2.8, alphaMul: 1 };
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
    // Above hull so glowing parts read on crystals / reactor, not under plating.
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
        const lag = i * 0.4;
        const local = 0.5 + 0.5 * Math.sin(nowSec * 2.4 + phase + lag);
        // Keep pulse in a modest band so additive hotspots don't wash out hull detail.
        core.alpha = 0.2 + 0.28 * local;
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
        // Single tight hex just inside the footprint — no outer halo or feeder stubs.
        g.regularPoly(0, 0, r * 0.92, 6, nowSec * 0.12 + phase * 0.05).stroke({
            width: 1.15,
            color: MASS_UPGRADE_GLOW,
            alpha: 0.18 + 0.22 * beat
        });
        return;
    }

    // Power plant: thin reactor arcs inside the hull, soft core rim (no filled washout).
    const segments = 6;
    for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2 + nowSec * 0.7 + phase;
        const span = (Math.PI * 2) / segments / 1.6;
        g.moveTo(Math.cos(a0) * r * 0.72, Math.sin(a0) * r * 0.72)
            .arc(0, 0, r * 0.72, a0, a0 + span)
            .stroke({ width: 1.35, color: ENERGY_UPGRADE_CORE, alpha: 0.14 + 0.2 * beat });
    }
    g.circle(0, -r * 0.08, r * 0.26).stroke({
        width: 1.1,
        color: ENERGY_UPGRADE_CORE,
        alpha: 0.14 + 0.18 * beat
    });
}

function drawIconUpgradeMark(g: Graphics, type: string, radius: number, beat: number): void {
    g.clear();
    const size = Math.max(7, radius * 0.45);
    if (type === 'extractor') {
        g.circle(0, 0, size * 0.75).stroke({
            width: 1.2,
            color: MASS_UPGRADE_GLOW,
            alpha: 0.35 + 0.25 * beat
        });
        g.circle(0, 0, size * 0.28).fill({
            color: MASS_UPGRADE_GLOW,
            alpha: 0.35 + 0.25 * beat
        });
        return;
    }
    g.circle(0, 0, size * 0.8).stroke({
        width: 1.2,
        color: ENERGY_UPGRADE_CORE,
        alpha: 0.35 + 0.25 * beat
    });
    g.circle(0, 0, size * 0.26).fill({
        color: ENERGY_UPGRADE_CORE,
        alpha: 0.35 + 0.25 * beat
    });
}
