import { Assets, Rectangle, Texture } from 'pixi.js';
import type { StructureTypeId } from '$lib/game/constants/structureTypes';
import type { UnitTypeId } from '$lib/game/constants/unitTypes';
import type { ArenaTheme } from '$lib/game/maps/arenaDefs';
import {
    collectArtUrls,
    EXPLOSION_FRAME_COUNT,
    EXPLOSION_SIZES,
    explosionSheetUrl,
    structureAccentUrl,
    structureBaseUrl,
    structureDamageHeavyUrl,
    structureDamageMidUrl,
    structureGlowUrl,
    structureIconUrl,
    terrainGroundUrl,
    type ExplosionArtSize,
    unitAccentUrl,
    unitBaseUrl,
    unitDamageHeavyUrl,
    unitDamageMidUrl,
    unitIconUrl,
    projectileTrailUrl
} from '$lib/renderer/assetManifest';

/** Fit authored sprite into collision radius (world units). */
export function spriteWorldScale(radius: number, textureWidth: number, fit = 2.55): number {
    return (radius * fit) / Math.max(1, textureWidth);
}

export async function loadWarfrontArt(): Promise<void> {
    await Assets.load(collectArtUrls());
}

export function tex(url: string): Texture {
    return Assets.get(url);
}

export function unitTextures(type: UnitTypeId): {
    base: Texture;
    accent: Texture;
    icon: Texture;
    damageMid: Texture;
    damageHeavy: Texture;
} {
    return {
        base: tex(unitBaseUrl(type)),
        accent: tex(unitAccentUrl(type)),
        icon: tex(unitIconUrl(type)),
        damageMid: tex(unitDamageMidUrl(type)),
        damageHeavy: tex(unitDamageHeavyUrl(type))
    };
}

export function structureTextures(type: StructureTypeId): {
    base: Texture;
    accent: Texture;
    icon: Texture;
    damageMid: Texture;
    damageHeavy: Texture;
} {
    return {
        base: tex(structureBaseUrl(type)),
        accent: tex(structureAccentUrl(type)),
        icon: tex(structureIconUrl(type)),
        damageMid: tex(structureDamageMidUrl(type)),
        damageHeavy: tex(structureDamageHeavyUrl(type))
    };
}

export function terrainTexture(theme: ArenaTheme): Texture {
    return tex(terrainGroundUrl(theme));
}

export function structureGlowTexture(): Texture {
    return tex(structureGlowUrl());
}

export function trailTexture(): Texture {
    return tex(projectileTrailUrl());
}

const explosionFrameCache = new Map<ExplosionArtSize, Texture[]>();

/** Horizontal 8-frame explosion strips → Texture frames. */
export function explosionFrames(size: ExplosionArtSize): Texture[] {
    let frames = explosionFrameCache.get(size);
    if (frames) return frames;
    const sheet = tex(explosionSheetUrl(size));
    const fw = sheet.width / EXPLOSION_FRAME_COUNT;
    const fh = sheet.height;
    frames = [];
    for (let i = 0; i < EXPLOSION_FRAME_COUNT; i++) {
        frames.push(
            new Texture({
                source: sheet.source,
                frame: new Rectangle(i * fw, 0, fw, fh)
            })
        );
    }
    explosionFrameCache.set(size, frames);
    return frames;
}

export function warmExplosionFrames(): void {
    for (const size of EXPLOSION_SIZES) explosionFrames(size);
}

/** HP ratio → damage overlay tier. */
export type DamageTier = 'none' | 'mid' | 'heavy';

export function damageTier(hpRatio: number): DamageTier {
    if (hpRatio >= 0.66) return 'none';
    if (hpRatio >= 0.33) return 'mid';
    return 'heavy';
}
