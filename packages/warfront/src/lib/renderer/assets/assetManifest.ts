import type { ArenaTheme } from '#lib/game/maps/arenaDefs.js';
import type { StructureTypeId } from '#lib/game/constants/structureTypes.js';
import type { UnitTypeId } from '#lib/game/constants/unitTypes.js';

/** Public URLs under Vite `static/` (served from `/`). */
export function artUrl(path: string): string {
    return `/art/${path}`;
}

export const UNIT_ART_IDS: readonly UnitTypeId[] = [
    'engineer',
    'scout',
    'tank',
    'mobileArtillery',
    'heavyTank',
    'rocketTruck',
    'plasmaEngine',
    'infernalHowitzer',
    'stormColossus'
] as const;

export const STRUCTURE_ART_IDS: readonly StructureTypeId[] = [
    'hq',
    'factory',
    'powerPlant',
    'extractor',
    'tower',
    'artillery',
    'researchPlant',
    'heavyTower',
    'heavyArtillery',
    'shieldGenerator'
] as const;

export const TERRAIN_THEMES: readonly ArenaTheme[] = [
    'desert',
    'salt',
    'frozen',
    'volcanic',
    'wetland'
] as const;

export const EXPLOSION_SIZES = ['small', 'medium', 'large'] as const;
export type ExplosionArtSize = (typeof EXPLOSION_SIZES)[number];

export const EXPLOSION_FRAME_COUNT = 8;

/**
 * Structures that get a soft additive idle bloom.
 * Extractors / power plants use dedicated idle FX instead (extraction motes / core pulse).
 */
export const STRUCTURE_GLOW_TYPES = new Set<StructureTypeId>(['researchPlant', 'shieldGenerator']);

export function unitBaseUrl(type: UnitTypeId): string {
    return artUrl(`units/${type}.png`);
}
export function unitAccentUrl(type: UnitTypeId): string {
    return artUrl(`units/${type}-accent.png`);
}
export function unitIconUrl(type: UnitTypeId): string {
    return artUrl(`units/${type}-icon.png`);
}
export function unitDamageMidUrl(type: UnitTypeId): string {
    return artUrl(`units/${type}-damage-mid.png`);
}
export function unitDamageHeavyUrl(type: UnitTypeId): string {
    return artUrl(`units/${type}-damage-heavy.png`);
}

export function structureBaseUrl(type: StructureTypeId): string {
    return artUrl(`structures/${type}.png`);
}
export function structureAccentUrl(type: StructureTypeId): string {
    return artUrl(`structures/${type}-accent.png`);
}
export function structureIconUrl(type: StructureTypeId): string {
    return artUrl(`structures/${type}-icon.png`);
}
export function structureDamageMidUrl(type: StructureTypeId): string {
    return artUrl(`structures/${type}-damage-mid.png`);
}
export function structureDamageHeavyUrl(type: StructureTypeId): string {
    return artUrl(`structures/${type}-damage-heavy.png`);
}

export function terrainGroundUrl(theme: ArenaTheme): string {
    return artUrl(`terrain/${theme}-ground.png`);
}

export function explosionSheetUrl(size: ExplosionArtSize): string {
    return artUrl(`fx/explosion-${size}.png`);
}

export function structureGlowUrl(): string {
    return artUrl('fx/structure-glow.png');
}

export function projectileTrailUrl(): string {
    return artUrl('fx/projectile-trail.png');
}

export function legRopeUrl(): string {
    return artUrl('fx/leg-rope.png');
}

export function plasmaRailRopeUrl(): string {
    return artUrl('fx/plasma-rail-rope.png');
}

/** Every PNG the battlefield renderer needs at init. */
export function collectArtUrls(): string[] {
    const urls: string[] = [];
    for (const id of UNIT_ART_IDS) {
        urls.push(
            unitBaseUrl(id),
            unitAccentUrl(id),
            unitIconUrl(id),
            unitDamageMidUrl(id),
            unitDamageHeavyUrl(id)
        );
    }
    for (const id of STRUCTURE_ART_IDS) {
        urls.push(
            structureBaseUrl(id),
            structureAccentUrl(id),
            structureIconUrl(id),
            structureDamageMidUrl(id),
            structureDamageHeavyUrl(id)
        );
    }
    for (const theme of TERRAIN_THEMES) {
        urls.push(terrainGroundUrl(theme));
    }
    for (const size of EXPLOSION_SIZES) {
        urls.push(explosionSheetUrl(size));
    }
    urls.push(structureGlowUrl(), projectileTrailUrl(), legRopeUrl(), plasmaRailRopeUrl());
    return urls;
}
