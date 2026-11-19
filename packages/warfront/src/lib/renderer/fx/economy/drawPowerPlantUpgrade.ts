import type { Graphics } from 'pixi.js';
import {
    ENERGY_UPGRADE_CORE,
    ENERGY_UPGRADE_HOT,
    ENERGY_UPGRADE_TOWER
} from '#lib/renderer/fx/economy/upgradeColors.js';

/** Reactor cage braces + energy conduits out to cooling towers / side banks. */
export function drawPowerPlantUpgradeStructure(g: Graphics, r: number): void {
    g.clear();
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

    const towers: Array<{ x: number; y: number }> = [
        { x: -r * 0.38, y: -r * 0.72 },
        { x: r * 0.38, y: -r * 0.72 }
    ];
    for (const t of towers) {
        g.moveTo(0, -r * 0.18)
            .lineTo(t.x * 0.45, -r * 0.4)
            .lineTo(t.x, t.y)
            .stroke({
                width: 1.7,
                color: ENERGY_UPGRADE_TOWER,
                alpha: 0.7
            });
        g.circle(t.x, t.y, 2.4).fill({ color: ENERGY_UPGRADE_TOWER, alpha: 0.8 });
    }

    for (const sx of [-r * 0.62, r * 0.62]) {
        g.roundRect(sx - 2.5, r * 0.02, 5, 8, 1).fill({ color: ENERGY_UPGRADE_TOWER, alpha: 0.35 });
        g.circle(sx, r * 0.12, 1.8).fill({ color: ENERGY_UPGRADE_TOWER, alpha: 0.75 });
    }
}
