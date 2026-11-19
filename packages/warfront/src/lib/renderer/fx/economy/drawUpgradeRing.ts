import { Graphics } from 'pixi.js';
import {
    ENERGY_UPGRADE_CORE,
    MASS_UPGRADE_GLOW,
    MASS_UPGRADE_HOT
} from '#lib/renderer/fx/economy/upgradeColors.js';

/** Build upgrade ring geometry once (call from create — never clear/redraw per frame). */
export function buildUpgradeRing(g: Graphics, type: string, radius: number): void {
    g.clear();
    const r = radius;

    if (type === 'extractor') {
        g.regularPoly(0, -r * 0.02, r * 0.88, 6, 0).stroke({
            width: 1.4,
            color: MASS_UPGRADE_GLOW,
            alpha: 0.45
        });
        g.regularPoly(0, -r * 0.02, r * 0.55, 6, 0.4).stroke({
            width: 1.1,
            color: MASS_UPGRADE_HOT,
            alpha: 0.35
        });
        return;
    }

    const segments = 6;
    for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2;
        const span = (Math.PI * 2) / segments / 1.8;
        g.moveTo(Math.cos(a0) * r * 0.5, Math.sin(a0) * r * 0.5 - r * 0.02)
            .arc(0, -r * 0.02, r * 0.5, a0, a0 + span)
            .stroke({ width: 1.5, color: ENERGY_UPGRADE_CORE, alpha: 0.4 });
    }
}

/** Animate pre-built upgrade ring via transform/alpha only (no Graphics.clear). */
export function animateUpgradeRing(
    g: Graphics,
    type: string,
    nowSec: number,
    phase: number,
    beat: number
): void {
    g.alpha = 0.55 + 0.45 * beat;
    if (type === 'extractor') {
        g.rotation = nowSec * 0.15 + phase * 0.05;
    } else {
        g.rotation = nowSec * 0.9 + phase;
    }
}

/** Build strategic-icon upgrade mark once. */
export function buildIconUpgradeMark(g: Graphics, type: string, radius: number): void {
    g.clear();
    const size = Math.max(7, radius * 0.45);
    if (type === 'extractor') {
        g.circle(0, 0, size * 0.75).stroke({
            width: 1.2,
            color: MASS_UPGRADE_GLOW,
            alpha: 0.7
        });
        g.circle(0, 0, size * 0.28).fill({
            color: MASS_UPGRADE_GLOW,
            alpha: 0.7
        });
        return;
    }
    g.circle(0, 0, size * 0.8).stroke({
        width: 1.2,
        color: ENERGY_UPGRADE_CORE,
        alpha: 0.7
    });
    g.circle(0, 0, size * 0.26).fill({
        color: ENERGY_UPGRADE_CORE,
        alpha: 0.7
    });
}

/** Pulse icon mark alpha only. */
export function animateIconUpgradeMark(g: Graphics, beat: number): void {
    g.alpha = 0.55 + 0.45 * beat;
}

/** @deprecated Prefer buildUpgradeRing + animateUpgradeRing — kept for any stray callers. */
export function drawUpgradeRing(
    g: Graphics,
    type: string,
    radius: number,
    nowSec: number,
    phase: number,
    beat: number
): void {
    if ((g as Graphics & { __wfBuilt?: boolean }).__wfBuilt) {
        animateUpgradeRing(g, type, nowSec, phase, beat);
        return;
    }
    buildUpgradeRing(g, type, radius);
    (g as Graphics & { __wfBuilt?: boolean }).__wfBuilt = true;
    animateUpgradeRing(g, type, nowSec, phase, beat);
}

/** @deprecated Prefer buildIconUpgradeMark + animateIconUpgradeMark. */
export function drawIconUpgradeMark(g: Graphics, type: string, radius: number, beat: number): void {
    if (!(g as Graphics & { __wfBuilt?: boolean }).__wfBuilt) {
        buildIconUpgradeMark(g, type, radius);
        (g as Graphics & { __wfBuilt?: boolean }).__wfBuilt = true;
    }
    animateIconUpgradeMark(g, beat);
}
