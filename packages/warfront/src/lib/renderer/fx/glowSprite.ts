import { Sprite, Texture } from 'pixi.js';

/** Additive tinted glow sprite for economy / structure FX. */
export function glowSprite(
    texture: Texture,
    tint: number,
    scale: number,
    x: number,
    y: number,
    alpha = 0.4
): Sprite {
    const s = new Sprite(texture);
    s.anchor.set(0.5);
    s.blendMode = 'add';
    s.tint = tint;
    s.scale.set(scale);
    s.alpha = alpha;
    s.position.set(x, y);
    return s;
}
