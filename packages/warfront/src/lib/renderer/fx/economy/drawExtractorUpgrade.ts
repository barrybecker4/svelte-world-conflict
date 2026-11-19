import type { Graphics } from 'pixi.js';
import { MASS_UPGRADE_GLOW, MASS_UPGRADE_HOT } from '#lib/renderer/fx/economy/upgradeColors.js';

/** Crystal feeder pipes + collector nodes bolted onto the extractor footprint. */
export function drawExtractorUpgradeStructure(g: Graphics, r: number): void {
    g.clear();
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
