import { Container, Graphics } from 'pixi.js';

/** Authored sprites use this scale factor for legacy procedural mines. */
export const ART_SCALE = 4;

/** Crystalline mass deposit marker. */
export function drawMine(color: number, glow: number): Container {
    const c = new Container();
    const g = new Graphics();
    const s = ART_SCALE;
    g.regularPoly(0, 0, 13 * s, 6, Math.PI / 6).fill({ color, alpha: 0.18 });
    g.poly([0, -9 * s, 6 * s, -2 * s, 3.4 * s, 7 * s, -3.4 * s, 7 * s, -6 * s, -2 * s])
        .fill(color)
        .stroke({
            width: s,
            color: glow
        });
    g.poly([0, -9 * s, 2 * s, -2.4 * s, 0, 7 * s]).fill({ color: glow, alpha: 0.55 });
    c.addChild(g);
    return c;
}
