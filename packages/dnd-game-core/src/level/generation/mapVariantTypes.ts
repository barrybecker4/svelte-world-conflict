import type { AuthoredTileGrid, LevelBlueprint } from '../types';

/** Result of offline map-variant build (generate-map-variants script). Not used at runtime. */
export interface BuiltMapVariant {
    blueprint: LevelBlueprint;
    baked: AuthoredTileGrid;
}

export interface BuiltMapVariantWithAttempts extends BuiltMapVariant {
    attempts: number;
}
