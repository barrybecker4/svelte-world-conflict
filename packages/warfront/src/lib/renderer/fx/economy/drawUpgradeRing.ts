import type { Graphics } from 'pixi.js';
import {
    ENERGY_UPGRADE_CORE,
    MASS_UPGRADE_GLOW,
    MASS_UPGRADE_HOT
} from '$lib/renderer/fx/economy/upgradeColors';

export function drawUpgradeRing(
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

    const segments = 6;
    for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2 + nowSec * 0.9 + phase;
        const span = (Math.PI * 2) / segments / 1.8;
        g.moveTo(Math.cos(a0) * r * 0.5, Math.sin(a0) * r * 0.5 - r * 0.02)
            .arc(0, -r * 0.02, r * 0.5, a0, a0 + span)
            .stroke({ width: 1.5, color: ENERGY_UPGRADE_CORE, alpha: 0.22 + 0.28 * beat });
    }
}

export function drawIconUpgradeMark(g: Graphics, type: string, radius: number, beat: number): void {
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
