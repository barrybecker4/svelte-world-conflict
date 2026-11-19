import { Container, Sprite, Texture } from 'pixi.js';
import type { ExplosionEvent } from '#lib/game/entities/gameTypes.js';
import { explosionVisual, hashString } from '#lib/renderer/helpers/renderHelpers.js';
import { explosionFrames } from '#lib/renderer/assets/spriteAssets.js';
import { isPointVisibleUnderFog } from '#lib/renderer/fx/fogVisibility.js';
import type { VisionGrid } from '#lib/game/simulation/map/vision.js';

function explosionStackMul(count: number): number {
    if (count <= 1) return 1;
    return Math.max(0.35, 1 / Math.sqrt(count * 0.55));
}

export interface ExplosionFogOpts {
    fogOn: boolean;
    vision: VisionGrid | null;
}

function destroyStaleSprites(map: Map<string, Sprite>, live: Set<string>): void {
    for (const [id, sprite] of map) {
        if (live.has(id)) continue;
        sprite.destroy();
        map.delete(id);
    }
}

/** Soft bloom sprites for live explosions; sprite frames drawn by ExplosionSpritePool. */
export class ExplosionGlowPool {
    private readonly glows = new Map<string, Sprite>();

    constructor(
        private readonly layer: Container,
        private readonly glowTexture: Texture
    ) {}

    sync(explosions: readonly ExplosionEvent[], fog: ExplosionFogOpts = { fogOn: false, vision: null }): void {
        const live = new Set<string>();
        const stackMul = explosionStackMul(explosions.length);
        for (const explosion of explosions) {
            if (!isPointVisibleUnderFog(fog.fogOn, fog.vision, explosion.x, explosion.y)) {
                continue;
            }
            live.add(explosion.id);
            const { life, radius, fade } = explosionVisual(explosion.size, explosion.ticksRemaining);
            let glow = this.glows.get(explosion.id);
            if (!glow) {
                glow = new Sprite(this.glowTexture);
                glow.anchor.set(0.5);
                glow.blendMode = 'add';
                this.layer.addChild(glow);
                this.glows.set(explosion.id, glow);
            }
            glow.position.set(explosion.x, explosion.y);
            const flash = life < 0.18 ? 1.15 : life < 0.45 ? 0.95 : 0.75;
            glow.scale.set((radius * 2.15 * flash) / 32);
            glow.tint = life < 0.15 ? 0xfff1c8 : life < 0.4 ? 0xffe08a : life < 0.7 ? 0xff8c3b : 0xff4a1a;
            const lifeAlpha = life < 0.2 ? 0.55 : life < 0.5 ? 0.4 : 0.22;
            glow.alpha = fade * lifeAlpha * stackMul;
        }
        destroyStaleSprites(this.glows, live);
    }

    clear(): void {
        for (const glow of this.glows.values()) glow.destroy();
        this.glows.clear();
    }
}

/** Asymmetric authored explosion spritesheets, driven by sim life. */
export class ExplosionSpritePool {
    private readonly sprites = new Map<string, Sprite>();

    constructor(private readonly layer: Container) {}

    sync(explosions: readonly ExplosionEvent[], fog: ExplosionFogOpts = { fogOn: false, vision: null }): void {
        const live = new Set<string>();
        const stackMul = explosionStackMul(explosions.length);
        for (const explosion of explosions) {
            if (!isPointVisibleUnderFog(fog.fogOn, fog.vision, explosion.x, explosion.y)) {
                continue;
            }
            live.add(explosion.id);
            const { life, radius, fade } = explosionVisual(explosion.size, explosion.ticksRemaining);
            const frames = explosionFrames(explosion.size);
            const frameIndex = Math.min(frames.length - 1, Math.floor(life * frames.length));
            let sprite = this.sprites.get(explosion.id);
            if (!sprite) {
                sprite = new Sprite(frames[frameIndex]!);
                sprite.anchor.set(0.5);
                sprite.rotation = ((hashString(explosion.id) % 628) / 100) * 0.35;
                this.layer.addChild(sprite);
                this.sprites.set(explosion.id, sprite);
            } else {
                sprite.texture = frames[frameIndex]!;
            }
            sprite.position.set(explosion.x, explosion.y);
            const frameW = frames[0]!.width;
            sprite.scale.set((radius * 2.35) / frameW);
            sprite.alpha = Math.min(0.72, fade * (life < 0.15 ? 0.85 : 0.7) * stackMul);
        }
        destroyStaleSprites(this.sprites, live);
    }

    clear(): void {
        for (const sprite of this.sprites.values()) sprite.destroy();
        this.sprites.clear();
    }
}
