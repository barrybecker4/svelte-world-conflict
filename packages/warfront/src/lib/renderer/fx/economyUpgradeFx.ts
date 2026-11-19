import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { drawExtractorUpgradeStructure } from '#lib/renderer/fx/economy/drawExtractorUpgrade.js';
import { drawPowerPlantUpgradeStructure } from '#lib/renderer/fx/economy/drawPowerPlantUpgrade.js';
import {
    animateIconUpgradeMark,
    animateUpgradeRing,
    buildIconUpgradeMark,
    buildUpgradeRing
} from '#lib/renderer/fx/economy/drawUpgradeRing.js';
import {
    ENERGY_UPGRADE_CORE,
    ENERGY_UPGRADE_HOT,
    ENERGY_UPGRADE_TOWER,
    MASS_UPGRADE_GLOW,
    MASS_UPGRADE_HOT
} from '#lib/renderer/fx/economy/upgradeColors.js';
import { glowSprite } from '#lib/renderer/fx/glowSprite.js';
import { phaseOffset } from '#lib/renderer/fx/phaseOffset.js';

export {
    ENERGY_UPGRADE_CORE,
    ENERGY_UPGRADE_HOT,
    ENERGY_UPGRADE_TOWER,
    MASS_UPGRADE_GLOW,
    MASS_UPGRADE_HOT
};

export interface EconomyUpgradeFxBundle {
    root: Container;
    structure: Graphics;
    ring: Graphics;
    cores: Sprite[];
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
        buildUpgradeRing(ring, type, r);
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
        buildUpgradeRing(ring, type, r);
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
    buildIconUpgradeMark(iconMark, type, r);
    iconMark.visible = false;

    return { root, structure, ring, cores, iconMark };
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

    const phase = phaseOffset(id);
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 2.4 + phase);
    const beat = 0.55 + 0.45 * pulse;

    if (iconMode) {
        fx.root.visible = false;
        fx.iconMark.visible = true;
        animateIconUpgradeMark(fx.iconMark, beat);
        return;
    }

    fx.iconMark.visible = false;
    fx.root.visible = true;

    for (let i = 0; i < fx.cores.length; i++) {
        const core = fx.cores[i]!;
        const lag = i * 0.35;
        const local = 0.5 + 0.5 * Math.sin(nowSec * 2.4 + phase + lag);
        core.alpha = 0.32 + 0.38 * local;
    }

    animateUpgradeRing(fx.ring, visual.type, nowSec, phase, beat);
}
